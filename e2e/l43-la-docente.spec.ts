import { randomBytes } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { BASE } from './base'
import { MIS_ALUMNOS, MIS_MATERIAS, MIS_TAREAS } from '../lib/textos'

/**
 * L43 · C553: el diálogo de «Borrar materia» cuenta lo que se va en cascada, contra la base de staging y sin borrar nada.
 * Sin IA. Datos ficticios `eqa-l43-` / `@staging.invalid`, borrados al final.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l43-la-docente.spec.ts --workers=1
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)

const PREFIJO = 'eqa-l43-'
const SUFIJO = Date.now().toString(36)

const sqlPromesa = sqlDeStaging()
type Sql = Awaited<typeof sqlPromesa>

async function limpiar(sql: Sql) {
  const ids = `${PREFIJO}%`
  await sql`DELETE FROM teacher_quizzes WHERE user_id LIKE ${ids}`
  await sql`DELETE FROM classrooms WHERE teacher_id LIKE ${ids}`
  await sql`DELETE FROM teacher_programs WHERE user_id LIKE ${ids}`
  await sql`DELETE FROM users WHERE id LIKE ${ids}`
}

async function persona(sql: Sql, id: string, nombre: string, modalidad: 'particular' | 'curso' | null) {
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
            VALUES (${id}, ${`stg-${id}@staging.invalid`}, ${nombre}, ${modalidad ? 'DOCENTE' : 'ALUMNO'}, true, ${modalidad}, NOW(), NOW())`
}

/** Una materia con 2 tareas, 2 grupos, 3 alumnos adentro (dos con el mismo nombre; una además figura agregada por nombre) y 1 agregado que no entró. */
async function sembrar(sql: Sql, modalidad: 'particular' | 'curso', caso = '') {
  const docente = `${PREFIJO}${caso}${modalidad}-${SUFIJO}`
  await persona(sql, docente, 'Docente Ficticia L43', modalidad)
  const materia = `Materia Ficticia ${modalidad} ${SUFIJO}`
  const [tp] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status)
    VALUES (${docente}, ${materia}, 'book-open', 'teal', '{}'::jsonb, '[{"id":"u1","name":"Unidad 1","topics":[{"id":"t1","name":"Tema uno"}]}]'::jsonb, 'Superior', 'manual', 'active')
    RETURNING id`) as { id: number }[]
  const grupos: number[] = []
  for (const n of [1, 2]) {
    const [g] = (await sql`INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status)
      VALUES (${docente}, ${tp.id}, ${`Grupo Ficticio ${n}`}, ${randomBytes(4).toString('hex').slice(0, 6).toUpperCase()}, 'open') RETURNING id`) as { id: number }[]
    grupos.push(Number(g.id))
    await sql`INSERT INTO teacher_quizzes (user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, created_at, updated_at)
      VALUES (${docente}, ${tp.id}, ${`Tarea Ficticia ${n}`}, ${materia}, 'teorico', 'saved', '[]', 1, '[]', NOW(), NOW())`
  }
  for (const [i, nombre] of ['Alumna Uno', 'Alumna Dos', 'Alumna Uno'].entries()) {
    const alumna = `${docente}-a${i}`
    await persona(sql, alumna, nombre, null)
    for (const grupo of grupos) {
      await sql`INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status) VALUES (${grupo}, ${alumna}, ${nombre}, true, 'active')`
    }
  }
  await sql`INSERT INTO classroom_invitations (classroom_id, nombre) VALUES (${grupos[0]}, 'alumna uno'), (${grupos[1]}, 'Alumna Tres')`
  return { docente, materia, materiaId: Number(tp.id) }
}

test.beforeAll(async () => limpiar(await sqlPromesa))
test.afterAll(async () => {
  const sql = await sqlPromesa
  await limpiar(sql)
  const [quedan] = (await sql`SELECT (SELECT COUNT(*) FROM users WHERE id LIKE ${`${PREFIJO}%`})::int AS n`) as { n: number }[]
  expect(quedan.n).toBe(0)
})

const ESPERADO = {
  particular: 'Se borra con su temario y sus 2 tareas. Tus 4 alumnos dejan de verla y perdés su seguimiento. No se puede deshacer.',
  curso: 'Se borra con su temario, sus 2 tareas y sus 2 cursos, y dejás de ver las entregas de sus 4 alumnos. No se puede deshacer.',
}

for (const modalidad of ['particular', 'curso'] as const) {
  test(`C553 · ${modalidad}: el diálogo cuenta lo que se borra`, async ({ browser }) => {
    test.setTimeout(300_000)
    const sql = await sqlPromesa
    const { docente, materia, materiaId } = await sembrar(sql, modalidad)
    const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR' })
    await sinPrimeraVez(ctx)
    const page = await ctx.newPage()
    page.setDefaultTimeout(60_000)
    await entrarConId(page, docente)
    await page.goto('/teacher?seccion=materias', { timeout: 120_000 })
    await esperarHidratacion(page)

    // La tarjeta es un botón debajo de sus propios botones chicos: con Enter no depende de dónde caiga el clic.
    await contenido(page).locator(`[data-materia-id="${materiaId}"]`).getByRole('button', { name: /^Ver el detalle de/ }).press('Enter')
    await page.getByRole('button', { name: MIS_MATERIAS.eliminarMateria, exact: true }).click()
    const dialogo = page.getByRole('alertdialog')
    await expect(dialogo).toContainText(materia)
    await expect(dialogo).toContainText(ESPERADO[modalidad])
    await dialogo.getByRole('button', { name: MIS_MATERIAS.borrarDialogo.cancelar }).click()

    const [sigue] = (await sql`SELECT COUNT(*)::int AS n FROM teacher_programs WHERE id = ${materiaId}`) as { n: number }[]
    expect(sigue.n).toBe(1)
    await ctx.close()
  })
}

test('C554 · el foco al cerrar «Borrar tarea» y «Agregar alumno»', async ({ browser }) => {
  test.setTimeout(300_000)
  const sql = await sqlPromesa
  const { docente } = await sembrar(sql, 'particular', 'foco-')
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR' })
  await sinPrimeraVez(ctx)
  const page = await ctx.newPage()
  page.setDefaultTimeout(60_000)
  await entrarConId(page, docente)

  await page.goto('/teacher?seccion=tareas', { timeout: 120_000 })
  await esperarHidratacion(page)
  const mas = contenido(page).getByRole('button', { name: MIS_TAREAS.masAria('Tarea Ficticia 1') })
  await mas.press('Enter')
  await page.getByRole('menuitem', { name: MIS_TAREAS.borrar }).press('Enter')
  await expect(page.getByRole('alertdialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('alertdialog')).toBeHidden()
  await expect(mas).toBeFocused()

  // Desde Hoy: el alta se abre por la URL, sin un botón de esta pantalla que la haya abierto.
  await page.goto('/teacher', { timeout: 120_000 })
  await esperarHidratacion(page)
  await contenido(page).locator('a[href*="agregar=1"]').first().click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(contenido(page).locator('[data-agregar-otro]')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(contenido(page).getByRole('button', { name: MIS_ALUMNOS.agregarOtro })).toBeFocused()
  await ctx.close()
})
