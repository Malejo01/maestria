import { mkdirSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { entrarConId, sqlDeStaging, elegirYGenerar, guardarYSeguir, capturaCompleta } from './ayudas'
import { borrarTodo, crearDocente, entrarDocente, simularGeneracionConStream } from './ar1-ayudas'
import { lunesDe } from '../lib/aviso-semanal'
import { semanaCorta } from '../lib/embudo-hitos'
import { formatearPesosConCentavos } from '../lib/numeros'
import { EMBUDO_HITOS } from '../lib/textos'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'

/**
 * Tanda AW · AW4 — Los hitos de activación del docente (064) y el embudo de cohortes, de punta a punta:
 *
 *   1. /profes?utm_source=meta&utm_campaign=AD-prueba deja la cookie `maestria_origen` (canal meta + campaña)
 *   2. el docente nuevo crea una materia, suma un alumno y manda una tarea (IA simulada, USD 0)
 *   3. hitos_docente tiene primera_materia, primer_alumno y primera_tarea, una fila cada uno; repetir
 *      la acción no duplica ni mueve la fecha
 *   4. como admin: /admin/embudo muestra la fila de la semana con «Anuncio de Meta» y la campaña;
 *      cargar un gasto ficticio calcula el costo por registro
 *
 * LÍMITE CONOCIDO: el ingreso de desarrollo (/sign-in/dev) sólo entra a usuarios que YA existen en
 * staging, y `registro` se marca únicamente cuando el alta crea la fila (callback signIn de auth.ts,
 * `xmax = 0`). Por eso `registro` no se puede provocar por la app en este entorno: el spec lo escribe
 * con los datos de la cookie capturada en el paso 1 (lo mismo que haría `marcarRegistro`) para poder
 * probar el embudo. Queda anotado en el informe como [NO PROBADO] el camino real del alta con Google.
 *
 * La parte de admin necesita una cuenta de ADMIN_EMAILS que exista en staging: no se usa ninguna cuenta
 * real. Si el lead pasa `AW4_ADMIN_ID` (id del usuario admin de prueba en staging), corre; si no, se salta.
 *
 *   npx playwright test e2e/aw4-hitos.spec.ts            (desde la carpeta que corre el dev server)
 *   AW4_ADMIN_ID=<id> npx playwright test e2e/aw4-hitos.spec.ts
 *
 * Todo lo que crea (docente @staging.invalid, materias, grupo, alumnos invitados, tareas, gasto) se borra al final.
 */
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-aw4-${SUFIJO}`
const MATERIA = `E2E AW4 Materia ${SUFIJO}`
const MATERIA_2 = `E2E AW4 Materia dos ${SUFIJO}`
const CURSO = `E2E AW4 Curso ${SUFIJO}`
const CAMPANA = 'AD-PRUEBA'
const ADMIN_ID = process.env.AW4_ADMIN_ID ?? ''
const DIR = carpetaDeCapturas('aw4')

test.describe.configure({ mode: 'serial' })

interface Hito {
  hito: string
  ocurrio_el: string
  canal: string | null
  ref: string | null
  utm_source: string | null
  utm_campaign: string | null
}

let cookieDeOrigen = ''
const invitados: string[] = []
let gastoPrevio: { monto: number } | null | undefined

async function hitosDe(id: string): Promise<Hito[]> {
  const sql = await sqlDeStaging()
  return (await sql`SELECT hito, ocurrio_el::text AS ocurrio_el, canal, ref, utm_source, utm_campaign FROM hitos_docente WHERE user_id = ${id} ORDER BY hito`) as Hito[]
}

test.beforeAll(async () => {
  mkdirSync(DIR, { recursive: true })
  const sql = await sqlDeStaging()
  const [tabla] = (await sql`SELECT to_regclass('hitos_docente') AS t`) as { t: string | null }[]
  test.skip(!tabla.t, 'Falta la migración 064 en staging')
  await crearDocente(sql, { id: DOCENTE_ID, nombre: 'Docente Prueba AW4', modalidad: 'curso', planPago: true, nivelPlan: 3 })
})

test.afterAll(async () => {
  const sql = await sqlDeStaging()
  await borrarTodo(sql, DOCENTE_ID, invitados) // los hitos se van con el usuario (ON DELETE CASCADE)
  const semana = lunesDe(new Date())
  if (gastoPrevio === null) await sql`DELETE FROM gasto_anuncios WHERE semana = ${semana}::date AND canal = 'meta' AND campana = ${CAMPANA}`.catch(() => {})
  else if (gastoPrevio) await sql`UPDATE gasto_anuncios SET monto_ars = ${gastoPrevio.monto} WHERE semana = ${semana}::date AND canal = 'meta' AND campana = ${CAMPANA}`.catch(() => {})
})

test('1 · /profes con UTM de Meta deja la cookie de origen con canal y campaña', async ({ page, context }) => {
  await page.goto('/profes?utm_source=meta&utm_campaign=AD-prueba')
  const cookie = (await context.cookies()).find((c) => c.name === 'maestria_origen')
  cookieDeOrigen = decodeURIComponent(cookie?.value ?? '')
  expect(cookieDeOrigen).toMatch(/^meta\|AD-PRUEBA\|\d{4}-\d{2}-\d{2}\|meta\|\|ad-prueba$/)
  expect(cookie?.httpOnly).toBe(true)
  await page.screenshot({ path: `${DIR}/01-profes.png` })
})

test('2 · el docente nuevo: materia, alumno y tarea marcan sus hitos, una sola vez', async ({ page }) => {
  test.setTimeout(300_000)
  const sql = await sqlDeStaging()


  // `registro` (ver LÍMITE CONOCIDO): con lo que dejó la cookie del paso 1.
  const [, ref, , utmSource, , utmCampana] = cookieDeOrigen.split('|')
  expect(ref).toBe(CAMPANA)
  await sql`
    INSERT INTO hitos_docente (user_id, hito, canal, ref, utm_source, utm_campaign)
    VALUES (${DOCENTE_ID}, 'registro', 'meta', ${ref}, ${utmSource}, ${utmCampana}) ON CONFLICT DO NOTHING
  `

  await simularGeneracionConStream(page)
  await entrarDocente(page, DOCENTE_ID)
  // Sin materia todavía: no hay hitos de actividad.
  expect((await hitosDe(DOCENTE_ID)).map((h) => h.hito)).toEqual(['registro'])

  // ── materia ──
  const programa = (nombre: string) => ({
    subjectName: nombre,
    units: [{ id: 'u1', name: 'Unidad 1: Fracciones', topics: [{ id: 't1', name: 'Fracciones equivalentes' }, { id: 't2', name: 'Suma de fracciones' }] }],
    pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '3er Año', complexity: 'media', assessmentStyle: 'Ejercicios y problemas.', methodology: 'Clases con ejemplos y práctica guiada.' },
    nivel: 'Secundario',
    grado: '3er Año',
    createdFrom: 'manual',
  })
  const m1 = await page.request.post('/api/teacher/programs', { data: programa(MATERIA) })
  expect(m1.ok(), await m1.text()).toBe(true)
  const programaId = ((await m1.json()) as { program: { id: number } }).program.id
  await expect.poll(async () => (await hitosDe(DOCENTE_ID)).map((h) => h.hito), { timeout: 30_000 }).toContain('primera_materia')

  // ── alumno (invitado que entra por el código del grupo) ──
  const aula = await page.request.post('/api/teacher/classrooms', { data: { teacherProgramId: programaId, name: CURSO } })
  expect(aula.ok(), await aula.text()).toBe(true)
  const { id: grupoId, join_code: codigo } = ((await aula.json()) as { classroom: { id: number; join_code: string } }).classroom
  const unirse = async (nombre: string) => {
    const r = await fetch(`${BASE}/api/classrooms/join`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: codigo, displayName: nombre }) })
    expect(r.ok, `${nombre}: ${r.status} ${await r.text()}`).toBe(true)
  }
  await unirse('Alumno Prueba AW4 Uno')
  await expect.poll(async () => (await hitosDe(DOCENTE_ID)).map((h) => h.hito), { timeout: 30_000 }).toContain('primer_alumno')

  // ── tarea: generar, revisar, guardar y mandar (IA simulada) ──
  await page.goto('/teacher?seccion=materias')
  const tarjeta = page
    .locator('div')
    .filter({ has: page.getByText(MATERIA, { exact: true }) })
    .filter({ has: page.getByRole('button', { name: 'Crear cuestionario' }) })
    .last()
  await tarjeta.getByRole('button', { name: 'Crear cuestionario' }).click()
  await page.getByRole('button', { name: /Unidad 1:/ }).first().click()
  await page.getByRole('button', { name: /^Generar cuestionario/ }).click()
  await elegirYGenerar(page, 5)
  await guardarYSeguir(page, 'Mandar la tarea')
  const mandar = page.getByRole('dialog', { name: 'Mandar la tarea' })
  await expect(mandar).toBeVisible({ timeout: 30_000 })
  await mandar.getByRole('button', { name: 'Mandar la tarea' }).click()
  await expect(page.getByText(/^La tarea ya está en el (grupo|curso)\.$/)).toBeVisible({ timeout: 60_000 })
  await page.screenshot({ path: `${DIR}/02-tarea-mandada.png` })
  await expect.poll(async () => (await hitosDe(DOCENTE_ID)).map((h) => h.hito), { timeout: 30_000 }).toContain('primera_tarea')

  // ── los hitos, con su canal ──
  const antes = await hitosDe(DOCENTE_ID)
  expect(antes.map((h) => h.hito)).toEqual(['primer_alumno', 'primera_materia', 'primera_tarea', 'registro'])
  const registro = antes.find((h) => h.hito === 'registro')!
  expect(registro).toMatchObject({ canal: 'meta', ref: CAMPANA, utm_source: 'meta', utm_campaign: 'ad-prueba' })

  // ── repetir cada acción no duplica ni mueve la fecha ──
  const m2 = await page.request.post('/api/teacher/programs', { data: programa(MATERIA_2) })
  expect(m2.ok(), await m2.text()).toBe(true)
  await unirse('Alumno Prueba AW4 Dos')
  const quiz = (await sql`SELECT id FROM teacher_quizzes WHERE user_id = ${DOCENTE_ID} ORDER BY id DESC LIMIT 1`) as { id: number }[]
  expect(quiz.length).toBe(1)
  const otra = await page.request.post(`/api/teacher/classrooms/${grupoId}/assignments`, { data: { teacherQuizId: quiz[0].id } })
  expect(otra.ok(), await otra.text()).toBe(true)
  await page.waitForTimeout(4000) // espera negativa: los hitos se marcan en `after()` y se prueba que NO cambian; no hay señal de algo que no ocurre
  const despues = await hitosDe(DOCENTE_ID)
  expect(despues).toEqual(antes)
  for (const h of ['registro', 'primera_materia', 'primer_alumno', 'primera_tarea']) {
    expect(despues.filter((x) => x.hito === h), h).toHaveLength(1)
  }

  // Quien se une queda como invitado: se borra al final.
  const guests = (await sql`SELECT m.user_id FROM classroom_members m WHERE m.classroom_id = ${grupoId}`) as { user_id: string }[]
  invitados.push(...guests.map((g) => g.user_id))
})

test('3 · /admin/embudo: la fila de la semana en «Anuncio de Meta» con la campaña, y el costo por registro', async ({ page }) => {
  test.skip(!ADMIN_ID, 'AW4_ADMIN_ID sin definir: la cuenta de ADMIN_EMAILS que existe en staging es una cuenta real y la app no tiene ingreso de admin de prueba sin tocar .env*. Pasar el id de un usuario de staging cuyo email esté en ADMIN_EMAILS del dev server.')
  test.setTimeout(180_000)
  const sql = await sqlDeStaging()
  const semana = lunesDe(new Date())
  const previo = (await sql`SELECT monto_ars::float8 AS monto FROM gasto_anuncios WHERE semana = ${semana}::date AND canal = 'meta' AND campana = ${CAMPANA}`) as { monto: number }[]
  gastoPrevio = previo[0] ?? null

  await entrarConId(page, ADMIN_ID)
  await page.goto('/admin/embudo')
  const fila = page.locator(`[data-cohorte="${semana}|meta|"]`)
  const filaCampana = page.locator(`[data-cohorte="${semana}|meta|${CAMPANA}"]`)
  await expect(fila).toBeVisible({ timeout: 60_000 })
  await expect(fila).toContainText(semana)
  await expect(fila).toContainText('Anuncio de Meta')
  await expect(filaCampana).toContainText(CAMPANA)
  // Nuestro docente llegó a los cuatro hitos: el conteo de cada uno es al menos 1.
  for (const h of ['registro', 'primera_materia', 'primer_alumno', 'primera_tarea']) {
    const n = Number(((await filaCampana.locator(`[data-hito="${h}"]`).innerText()).match(/^\d+/) ?? ['0'])[0])
    expect(n, h).toBeGreaterThanOrEqual(1)
  }
  await capturaCompleta(page, `${DIR}/03-embudo-antes.png`)

  // Cargar un gasto ficticio de la semana, en la campaña.
  const monto = 12345
  await page.getByLabel('Un día de la semana', { exact: true }).fill(semana)
  await page.getByLabel('Canal', { exact: true }).selectOption({ label: 'Anuncio de Meta' })
  await page.getByLabel('Campaña (opcional)', { exact: true }).fill(CAMPANA)
  await page.getByLabel('Monto en pesos', { exact: true }).fill(String(monto))
  await page.getByRole('button', { name: 'Guardar el gasto' }).click()
  await expect(page.getByText(EMBUDO_HITOS.gasto.guardado(formatearPesosConCentavos(monto), 'Anuncio de Meta', semanaCorta(semana), CAMPANA))).toBeVisible({ timeout: 30_000 })

  // El costo por registro = gasto / registros de la campaña esa semana (otros registros de AD-PRUEBA entran en la cuenta).
  await expect(async () => {
    const registros = Number(((await filaCampana.locator('[data-hito="registro"]').innerText()).match(/^\d+/) ?? ['0'])[0])
    expect(registros).toBeGreaterThanOrEqual(1)
    const esperado = `$ ${(monto / registros).toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`
    const celdas = filaCampana.locator('td')
    const total = await celdas.count()
    // Columnas: canal, 7 hitos, gasto, por registro, por activado, por pago.
    await expect(celdas.nth(total - 4)).toContainText(`$ ${monto.toLocaleString('es-AR')}`)
    await expect(celdas.nth(total - 3)).toHaveText(esperado)
  }).toPass({ timeout: 30_000 })
  await capturaCompleta(page, `${DIR}/03-embudo-con-gasto.png`)
})
