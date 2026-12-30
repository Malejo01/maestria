import { expect, test } from '@playwright/test'
import { aparece, contenido, elegirYGenerar, entrarConId, guardarYSeguir, marca, sqlDeStaging } from './ayudas'
import { borrarTodo, simularGeneracionConStream } from './ar1-ayudas'
import { BASE, HAY_STAGING, MOTIVO_SIN_STAGING, saltearPrimeraVez } from './az-ayudas'
import { CURSOS_LANDING as T, GRUPO } from '../lib/textos'

/**
 * L66-5 · Quien da clases en un curso llega a /cursos, entra, manda su primera tarea y el primer alumno la recibe por el link, a 390 px,
 * con la generación simulada (USD 0) y sin píxel.
 *
 * LÍMITE (como en l61-h2): el ingreso de desarrollo solo entra a usuarios que ya existen, así que la cuenta se crea en la base.
 * La cuenta nueva no tiene curso de instituto: ahí las tareas no llegan a las alumnas (C347) y no es lo que este camino promete.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l66-cursos.spec.ts --workers=1
 *
 * La docente (`eqa-l66c-…@staging.invalid`), su curso y el alumno invitado se borran al final.
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.use({ baseURL: BASE, viewport: { width: 390, height: 844 } })

const SELLO = Date.now().toString(36)
const DOCENTE_ID = `eqa-l66c-${SELLO}`
const MATERIA = `E2E · L66 Geografía ${marca()}`
const CURSO = `E2E · L66 2do B ${SELLO}`
const ANUNCIO = '/cursos?utm_source=instagram&utm_medium=paid&utm_campaign=cursos-2027-02&utm_content=a1-prueba'
const invitados: string[] = []

test.afterAll(async () => {
  const sql = await sqlDeStaging()
  await borrarTodo(sql, DOCENTE_ID, invitados)
})

test('L66 · de /cursos al link del curso y el primer alumno', async ({ page, browser }) => {
  test.setTimeout(420_000)
  const sql = await sqlDeStaging()
  const deMeta: string[] = []
  page.on('request', (r) => {
    if (/facebook\.(net|com)/.test(new URL(r.url()).hostname)) deMeta.push(r.url())
  })
  const errores: string[] = []
  page.on('pageerror', (e) => errores.push(`${page.url()} ${e.message}`))
  await simularGeneracionConStream(page)
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (boton) => {
    await boton.click()
  })

  // ── 1 · La página: un solo botón, con las UTM, y sin píxel ──────────────────
  await page.goto(ANUNCIO)
  await expect(page.getByRole('heading', { level: 1, name: T.titulo })).toBeVisible()
  // Un solo botón en la página (los enlaces legales del pie son del marco de entrada).
  await expect(page.getByRole('main').getByRole('link', { name: T.empezar })).toHaveCount(1)
  await page.getByRole('link', { name: T.empezar }).click()
  await page.waitForURL(/\/sign-in\?/)
  expect(Object.fromEntries(new URL(page.url()).searchParams)).toMatchObject({
    rol: 'docente',
    callbackUrl: '/teacher',
    origen: 'cursos',
    modalidad: 'curso',
    utm_source: 'instagram',
    utm_campaign: 'cursos-2027-02',
    utm_content: 'a1-prueba',
  })
  expect(deMeta, 'en /cursos no se carga el píxel').toEqual([])

  // ── 2 · La cuenta nueva entra: la modalidad ya viene del link ───────────────
  await sql`
    INSERT INTO users (id, email, name, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, 'Docente Prueba L66', NOW(), NOW())
  `
  await page.evaluate(() => localStorage.setItem('maestria-rol-elegido', 'docente')) // lo que deja el botón de Google
  await entrarConId(page, DOCENTE_ID)
  await page.goto('/')
  const soyDocente = page.getByRole('button', { name: /Soy docente/ })
  if (await aparece(soyDocente, 5_000)) await soyDocente.click()
  await page.waitForURL(/\/teacher/, { timeout: 60_000 })
  await expect(contenido(page).locator('[data-sin-materia]')).toBeVisible({ timeout: 60_000 })
  const [cuenta] = (await sql`SELECT modalidad FROM users WHERE id = ${DOCENTE_ID}`) as { modalidad: string }[]
  expect(cuenta.modalidad).toBe('curso')

  // ── 3 · La materia, con el plan oficial ─────────────────────────────────────
  await page.goto('/teacher?seccion=materias')
  await page.getByRole('button', { name: 'Crear materia' }).first().click()
  const materia = page.getByRole('dialog', { name: 'Crear materia' })
  await materia.getByRole('button', { name: /Nivel Secundario/ }).click()
  await materia.getByRole('button', { name: '2do Año' }).click()
  await materia.getByRole('button', { name: 'Continuar' }).click()
  await materia.getByRole('button', { name: 'Geografía', exact: true }).click()
  await materia.getByRole('textbox', { name: 'Nombre de la materia' }).fill(MATERIA)
  await materia.getByRole('button', { name: 'Continuar' }).click()
  await materia.getByRole('button', { name: 'No, elegir del plan oficial' }).click()
  await materia.getByRole('button', { name: /Sumar toda la unidad: Dimensión Ambiental/ }).click()
  await materia.getByRole('button', { name: 'Continuar' }).click()
  await materia.getByRole('textbox', { name: 'Tu metodología de enseñanza' }).fill('Clases con mapas y casos reales.')
  await materia.getByRole('button', { name: 'Crear materia' }).click()
  await expect(materia).toBeHidden()

  // ── 4 · El curso, la tarea (IA simulada), revisar y mandar ──────────────────
  await page.goto('/teacher?seccion=alumnos&vista=grupos&crear=grupo')
  const curso = page.getByRole('dialog', { name: /^Crear un (curso|grupo)$/ })
  await curso.getByRole('textbox', { name: /^Nombre del (curso|grupo)$/ }).fill(CURSO)
  await curso.getByRole('button', { name: /^Crear (curso|grupo)$/ }).click()
  await page.waitForURL(/\/teacher\/grupos\/\d+/, { timeout: 60_000 })

  await page.goto('/teacher?seccion=materias')
  // La docente es nueva: hay una sola materia, así que hay un solo «Crear tarea».
  await contenido(page).getByRole('button', { name: 'Crear tarea' }).first().click()
  await page.getByRole('button', { name: /Unidad 1:/ }).first().click()
  await page.getByRole('button', { name: /^Generar la tarea/ }).click()
  await elegirYGenerar(page, 5)
  await guardarYSeguir(page, 'Mandar la tarea')
  const mandar = page.getByRole('dialog', { name: 'Mandar la tarea' })
  await mandar.getByRole('button', { name: 'Mandar la tarea' }).click()
  await expect(page.getByRole('heading', { name: /^La tarea ya está en el (grupo|curso)\.$/ })).toBeVisible({ timeout: 60_000 })

  // ── 5 · El primer alumno entra por el link, con su nombre y sin cuenta ──────
  const [grupo] = (await sql`SELECT id, join_code FROM classrooms WHERE teacher_id = ${DOCENTE_ID}`) as { id: number; join_code: string }[]
  const contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 } })
  try {
    const alumno = await contexto.newPage()
    await alumno.goto(`/aula/${grupo.join_code}`)
    await alumno.getByLabel(GRUPO.nombre.etiqueta, { exact: true }).fill('Lucía Prueba L66')
    await alumno.getByRole('button', { name: /^Entrar/ }).first().click()
    await expect
      .poll(async () => {
        const filas = (await sql`SELECT user_id FROM classroom_members WHERE classroom_id = ${grupo.id} AND status = 'active' AND display_name = 'Lucía Prueba L66'`) as { user_id: string }[]
        if (filas[0] && !invitados.includes(filas[0].user_id)) invitados.push(filas[0].user_id)
        return filas.length
      }, { timeout: 60_000 })
      .toBe(1)
    await alumno.goto('/aulas')
    await saltearPrimeraVez(alumno)
    await expect(alumno.getByRole('button', { name: 'Empezar tarea' }).first()).toBeVisible({ timeout: 60_000 })
  } finally {
    await contexto.close()
  }
  expect(errores).toEqual([])
})
