import { mkdirSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, marca, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { AUTODIDACTA, AUTODIDACTA_PROGRESO, CURSOS_INSTITUTO, SEGUIMIENTO_CURSO } from '../lib/textos'
import { PREGUNTAS_POR_DIA } from '../lib/autodidacta'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'

/**
 * CI3 · La docente del curso sugiere temas y las alumnas los ven en su materia (docs/tandas/tanda-ci-2026-12-20.md). Sin IA: el pedido a
 * `/api/generate-quiz` se intercepta con `page.route`, se mira el cuerpo y se aborta. Estilo de e2e/cg5-como-te-ve.spec.ts y bz-seguimiento.
 *
 *   1. La docente crea el curso; dos alumnas se suman y UNA comparte (la otra no).
 *   2. La docente sugiere 2 temas a 1366 y los cambia a 390; el contador es `role=status` y el tope es 3.
 *   3. Las dos alumnas, a 390, ven «{docente} sugiere practicar: X · Y.» (compartan o no); «Practicar estos temas» pide esos temas.
 *   4. La fila de la docente sigue mostrando solo a la que comparte: la sugerencia no suma ni resta a nadie.
 *   5. Vence a los 7 días y 1 minuto (se envejece por SQL): la alumna ya no la ve.
 *   6. «Quitar sugerencia» la saca en el momento.
 *   7. Con el curso cerrado no aparece, y la ruta de la docente da 404.
 *
 * Requiere la migración 077 en staging. Datos «stg-ci3-…» / @staging.invalid sobre el «Instituto Demo»; todo se borra en el `afterAll`.
 * No se corre en CI.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/ci3-sugerencia.spec.ts --workers=1
 */
const DOCENTE_VP = { width: 1366, height: 800 }
const ALUMNA_VP = { width: 390, height: 844 }
const DIR = carpetaDeCapturas('ci3-e2e')
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-ci3-docente-${SUFIJO}`
const ALUMNA1_ID = `stg-ci3-alumna1-${SUFIJO}`
const ALUMNA2_ID = `stg-ci3-alumna2-${SUFIJO}`
const DOCENTE_NOMBRE = `Docente Prueba CI3 ${SUFIJO}`
const ALUMNA1_NOMBRE = `Alumna Uno CI3 ${SUFIJO}`
const ALUMNA2_NOMBRE = `Alumna Dos CI3 ${SUFIJO}`
const CURSO = `E2E CI3 · Análisis I ${marca()}`
const INSTITUTO_SLUG = 'instituto-demo'

const C = CURSOS_INSTITUTO
const S = SEGUIMIENTO_CURSO
const Q = SEGUIMIENTO_CURSO.sugerir
const V = CURSOS_INSTITUTO.sugerencia

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let ctxDocente: BrowserContext
let ctxAlumna1: BrowserContext
let ctxAlumna2: BrowserContext
let docente: Page
let alumna1: Page
let alumna2: Page
let institucionId = 0
let programaId = 0
let programaCreado = false
let temas: string[] = []
let miembroCreado = false
let cursoId = 0
let materia1 = 0
let materia2 = 0
/** Los temas que la docente sugiere al final (los que ven las alumnas). */
let sugeridos: string[] = []

const contexto = (browser: import('@playwright/test').Browser, viewport: { width: number; height: number }) =>
  browser.newContext({ baseURL: BASE, viewport, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
const foto = (p: Page, nombre: string) => p.screenshot({ path: `${DIR}/${nombre}.png`, fullPage: true })
const bloqueDeLaDocente = () => docente.locator('[data-sugerir-al-curso]')
const marcar = (nombre: string) => bloqueDeLaDocente().getByRole('checkbox', { name: nombre, exact: true }).first()

/** Una alumna abre el link y se suma; devuelve el id de su materia. */
async function sumarse(alumna: Page, url: string): Promise<number> {
  await alumna.goto(url)
  await alumna.getByRole('button', { name: C.sumarse.boton }).click()
  await alumna.waitForURL(/\/autodidacta\/\d+/, { timeout: 60_000 })
  return Number(new URL(alumna.url()).pathname.split('/').pop())
}

test.beforeAll(async ({ browser }) => {
  mkdirSync(DIR, { recursive: true })
  const sql = await sqlPromesa
  const [inst] = (await sql`SELECT id FROM instituciones WHERE slug = ${INSTITUTO_SLUG}`) as { id: number }[]
  if (!inst) throw new Error('No está el «Instituto Demo» en staging (scripts/seed-staging-instituto-demo.ts)')
  institucionId = Number(inst.id)
  const [existente] = (await sql`
    SELECT id, temario FROM programas_compartidos
    WHERE institucion_id = ${institucionId} AND nivel = 'Superior' AND estado = 'publicado' ORDER BY (nombre = 'Análisis Matemático I') DESC, id LIMIT 1
  `) as { id: number; temario: { topics?: { name?: string }[] }[] }[]
  let temario = existente?.temario
  if (existente) programaId = Number(existente.id)
  let distintos = new Set((Array.isArray(temario) ? temario : []).flatMap((u) => (u.topics ?? []).map((t) => t.name ?? '')).filter(Boolean))
  if (!existente || distintos.size < 4) {
    temario = [{ topics: [{ name: 'Límites' }, { name: 'Derivadas' }] }, { topics: [{ name: 'Integrales' }, { name: 'Series' }] }]
    const [nuevo] = (await sql`
      INSERT INTO programas_compartidos (slug, nombre, carrera, nivel, temario, estado, creado_por, institucion_id)
      VALUES (${`stgci3${SUFIJO}`.slice(0, 20)}, ${`Programa Prueba CI3 ${SUFIJO}`}, 'Carrera ficticia', 'Superior', ${JSON.stringify(temario)}::jsonb, 'publicado', ${DOCENTE_ID}, ${institucionId})
      RETURNING id
    `) as { id: number }[]
    programaId = Number(nuevo.id)
    programaCreado = true
    distintos = new Set((temario ?? []).flatMap((u) => (u.topics ?? []).map((t) => t.name ?? '')))
  }
  temas = [...distintos]

  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at) VALUES
      (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, ${DOCENTE_NOMBRE}, 'DOCENTE', true, 'curso', NOW(), NOW()),
      (${ALUMNA1_ID}, ${`${ALUMNA1_ID}@staging.invalid`}, ${ALUMNA1_NOMBRE}, 'ALUMNO', true, NULL, NOW(), NOW()),
      (${ALUMNA2_ID}, ${`${ALUMNA2_ID}@staging.invalid`}, ${ALUMNA2_NOMBRE}, 'ALUMNO', true, NULL, NOW(), NOW())
  `
  await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${institucionId}, ${DOCENTE_ID}, 'docente')`
  miembroCreado = true

  ctxDocente = await contexto(browser, DOCENTE_VP)
  ctxAlumna1 = await contexto(browser, ALUMNA_VP)
  ctxAlumna2 = await contexto(browser, ALUMNA_VP)
  for (const c of [ctxDocente, ctxAlumna1, ctxAlumna2]) await sinPrimeraVez(c)
  docente = await ctxDocente.newPage()
  alumna1 = await ctxAlumna1.newPage()
  alumna2 = await ctxAlumna2.newPage()
  await entrarConId(docente, DOCENTE_ID)
  await entrarConId(alumna1, ALUMNA1_ID)
  await entrarConId(alumna2, ALUMNA2_ID)
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  for (const c of [ctxDocente, ctxAlumna1, ctxAlumna2]) await c?.close().catch(() => {})
  const log = (que: string) => (e: unknown) => console.log(`[ci3-sugerencia] limpieza de ${que}:`, String(e).slice(0, 160))
  await sql`UPDATE teacher_programs SET curso_id = NULL WHERE curso_id IN (SELECT id FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID} OR nombre = ${CURSO})`.catch(log('materias del curso'))
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ANY(${[ALUMNA1_ID, ALUMNA2_ID]})`.catch(log('resultados'))
  await sql`DELETE FROM teacher_programs WHERE user_id = ANY(${[ALUMNA1_ID, ALUMNA2_ID]})`.catch(log('materias'))
  await sql`DELETE FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID} OR nombre = ${CURSO}`.catch(log('cursos'))
  if (miembroCreado) await sql`DELETE FROM miembros_institucion WHERE user_id = ${DOCENTE_ID}`.catch(log('membresía'))
  if (programaCreado) await sql`DELETE FROM programas_compartidos WHERE id = ${programaId}`.catch(log('programa'))
  await sql`DELETE FROM users WHERE id = ANY(${[DOCENTE_ID, ALUMNA1_ID, ALUMNA2_ID]})`.catch(log('usuarios'))
})

test('1 · la docente crea el curso, dos alumnas se suman y una comparte', async () => {
  test.setTimeout(180_000)
  await docente.goto('/teacher/institucion/cursos')
  await expect(docente.getByRole('heading', { name: C.docente.titulo, level: 1 })).toBeVisible({ timeout: 60_000 })
  await contenido(docente).getByLabel(C.docente.crear.nombre, { exact: true }).fill(CURSO)
  await docente.getByLabel(C.docente.crear.programa, { exact: true }).selectOption(String(programaId))
  await docente.getByRole('button', { name: C.docente.crear.boton }).click()
  const campo = docente.getByRole('textbox', { name: C.docente.link.etiqueta })
  await expect(campo).toBeVisible({ timeout: 60_000 })
  const link = new URL(await campo.inputValue())
  const sql = await sqlPromesa
  const [c] = (await sql`SELECT id FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID} AND nombre = ${CURSO}`) as { id: number }[]
  cursoId = Number(c.id)

  materia1 = await sumarse(alumna1, link.pathname)
  materia2 = await sumarse(alumna2, link.pathname)
  // La alumna 1 comparte con la casilla; la 2 no.
  const casilla = alumna1.getByRole('checkbox', { name: C.consentimiento.casilla })
  await expect(casilla).toBeVisible({ timeout: 60_000 })
  await casilla.click()
  await expect(casilla).toBeChecked({ timeout: 30_000 })
  await expect(alumna2.getByRole('checkbox', { name: C.consentimiento.casilla })).not.toBeChecked({ timeout: 60_000 })
  // Todavía no hay sugerencia: ningún bloque.
  await expect(alumna2.locator('[data-sugerencia-del-docente]')).toHaveCount(0)
})

test('2 · la docente sugiere 2 temas a 1366 y los cambia a 390', async () => {
  test.setTimeout(180_000)
  await docente.goto(`/teacher/institucion/seguimiento?curso=${cursoId}`)
  await expect(bloqueDeLaDocente()).toBeVisible({ timeout: 60_000 })
  await expect(docente.getByRole('heading', { name: Q.titulo })).toBeVisible()
  // CM6c: sin sugerencia ni precarga el bloque arranca plegado; se abre con un clic en el título.
  await expect(bloqueDeLaDocente().locator('details')).not.toHaveAttribute('open', '')
  await bloqueDeLaDocente().locator('summary').click()
  await expect(docente.getByText(Q.privacidad)).toBeVisible()
  await expect(docente.locator('[data-contador]')).toHaveText(Q.contador(0, 3))
  expect(await docente.locator('[data-contador]').getAttribute('role')).toBe('status')
  await expect(docente.getByRole('button', { name: Q.sugerir })).toBeDisabled()

  await marcar(temas[0]).check()
  await marcar(temas[1]).check()
  await expect(docente.locator('[data-contador]')).toHaveText(Q.contador(2, 3))
  await foto(docente, '01-docente-eligiendo-1366')
  await docente.getByRole('button', { name: Q.sugerir }).click()
  const vigente = docente.locator('[data-sugerencia-vigente]')
  await expect(vigente).toContainText(`Sugeriste: ${temas[0]} · ${temas[1]} (hasta el `, { timeout: 30_000 })
  await foto(docente, '02-docente-sugirio-1366')

  // A 390: sigue ahí, y «Cambiar» abre las casillas con lo que había; el tope es 3.
  await docente.setViewportSize(ALUMNA_VP)
  await docente.reload()
  await expect(docente.locator('[data-sugerencia-vigente]')).toContainText(`Sugeriste: ${temas[0]} · ${temas[1]}`, { timeout: 60_000 })
  await docente.getByRole('button', { name: Q.cambiar, exact: true }).click()
  await expect(marcar(temas[0])).toBeChecked()
  await marcar(temas[0]).uncheck()
  await marcar(temas[2]).check()
  await marcar(temas[3]).check()
  await expect(docente.locator('[data-contador]')).toHaveText(Q.contador(3, 3))
  // Con 3 marcadas, la que falta se bloquea (aunque haya más de 4 temas, alcanza con ver una sin marcar).
  const sinMarcar = bloqueDeLaDocente().locator('input[type="checkbox"]:not(:checked)').first()
  if (await sinMarcar.count()) await expect(sinMarcar).toBeDisabled()
  await foto(docente, '03-docente-cambiando-390')
  await docente.getByRole('button', { name: Q.sugerir }).click()
  sugeridos = [temas[1], temas[2], temas[3]]
  await expect(docente.locator('[data-sugerencia-vigente]')).toContainText(`Sugeriste: ${sugeridos.join(' · ')}`, { timeout: 30_000 })
  await foto(docente, '04-docente-sugirio-390')
  expect(await docente.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'sin desborde horizontal a 390').toBe(true)
})

test('3 · las dos alumnas la ven a 390, compartan o no, y «Practicar estos temas» pide esos temas', async () => {
  test.setTimeout(180_000)
  const texto = V.titulo(DOCENTE_NOMBRE, sugeridos)
  for (const [alumna, materia] of [[alumna1, materia1], [alumna2, materia2]] as const) {
    await alumna.goto(`/autodidacta/${materia}`)
    await expect(alumna.getByText(texto)).toBeVisible({ timeout: 60_000 })
    await expect(alumna.getByText(V.nota)).toBeVisible()
    expect(await alumna.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'sin desborde horizontal a 390').toBe(true)
    const api = await (await alumna.request.get(`/api/autodidacta/${materia}/curso`)).json()
    expect(api.sugerencia.temas).toEqual(sugeridos)
    // Nada de cuántas la ven ni quién la practicó.
    const visible = (await alumna.locator('[data-sugerencia-del-docente]').innerText()).toLowerCase()
    expect(visible).not.toMatch(/\d+ (alumn|compa)|practicaron/)
  }
  expect((await (await alumna1.request.get(`/api/autodidacta/${materia1}/curso`)).json()).compartir).toBe(true)
  expect((await (await alumna2.request.get(`/api/autodidacta/${materia2}/curso`)).json()).compartir).toBe(false)
  await foto(alumna2, '05-alumna-sin-compartir-390')

  // «Practicar estos temas» (la alumna que NO comparte): se mira el cuerpo del pedido y se aborta, sin IA.
  let cuerpo: { topics?: { name: string }[]; questionCount?: number; autodidactaTipo?: string } | null = null
  await alumna2.route('**/api/generate-quiz', async (ruta) => {
    cuerpo = JSON.parse(ruta.request().postData() ?? '{}')
    await ruta.abort()
  })
  await alumna2.goto(`/autodidacta/${materia2}`)
  await alumna2.getByRole('button', { name: V.practicar }).click()
  await expect.poll(() => cuerpo, { timeout: 30_000 }).not.toBeNull()
  expect(cuerpo!.topics!.map((t) => t.name)).toEqual(sugeridos)
  expect(cuerpo!.questionCount).toBe(PREGUNTAS_POR_DIA)
  expect(cuerpo!.autodidactaTipo).toBe('practica')
  await alumna2.unroute('**/api/generate-quiz')
})

test('3b · CL2 · la que ya decidió y ya practicó la ve bajo el título, en el HTML, y «Practicar estos temas» pide esos temas', async () => {
  test.setTimeout(180_000)
  const sql = await sqlPromesa
  // alumna1 ya compartió (decidió): con un resultado, su tarjeta del curso va abajo (CJ5) y la sugerencia sube bajo el título.
  // L24/L25: además de los sugeridos, un tema flojo que la docente NO sugirió, para ver que ese sí conserva su botón.
  const porTema = JSON.stringify([...sugeridos, temas[0]].map((tema) => ({ tema, correctas: 1, total: 3 })))
  await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema) VALUES (${ALUMNA1_ID}, ${materia1}, 'practica', ${porTema}::jsonb)`
  // El HTML que llega antes de hidratar ya la trae (sin portal ni fetch).
  const html = await (await alumna1.request.get(`/autodidacta/${materia1}`)).text()
  expect(html, 'la sugerencia viene en el HTML del servidor').toContain('data-sugerencia-del-docente')
  // El HTML con streaming puede traer la página dos veces (una oculta, que React reemplaza al hidratar): una sugerencia por copia.
  const copias = html.split('id="contenido"').length - 1
  expect(html.split('data-sugerencia-del-docente').length - 1, 'una sola vez por copia de la página').toBe(copias)

  await alumna1.goto(`/autodidacta/${materia1}`)
  const sugerencia = alumna1.locator('[data-sugerencia-del-docente]')
  await expect(sugerencia).toHaveCount(1, { timeout: 60_000 })
  const tarjeta = alumna1.locator('#compartir-con-docente')
  await expect(tarjeta).toBeVisible({ timeout: 60_000 })
  const y = async (l: import('@playwright/test').Locator) => (await l.boundingBox())!.y
  expect(await y(alumna1.getByRole('heading', { level: 1 })), 'después del título').toBeLessThan(await y(sugerencia))
  expect(await y(sugerencia), 'antes de la tarjeta del curso').toBeLessThan(await y(tarjeta))
  const paraHoy = alumna1.getByText(AUTODIDACTA.paraHoy, { exact: true })
  if (await paraHoy.count()) expect(await y(sugerencia), 'antes de «Para hoy»').toBeLessThan(await y(paraHoy.first()))
  await expect(alumna1.locator('[data-compartir-con-el-docente] [data-sugerencia-del-docente]'), 'no se repite en la tarjeta').toHaveCount(0)
  await foto(alumna1, '05b-cl2-bajo-el-titulo-390')

  // C431 y C435: los temas sugeridos no repiten el botón en «Lo que tenés que reforzar» y dicen dónde está; el otro lo conserva.
  const reforzar = contenido(alumna1).getByRole('heading', { name: AUTODIDACTA.loQueReforzar, exact: true }).locator('..')
  const filaDe = (tema: string) => reforzar.locator('li').filter({ has: alumna1.getByText(tema, { exact: true }) })
  for (const tema of sugeridos) {
    await expect(filaDe(tema), `la fila de «${tema}»`).toContainText(AUTODIDACTA_PROGRESO.yaArriba)
    await expect(filaDe(tema).locator('button'), `«${tema}» sin botón`).toHaveCount(0)
  }
  await expect(filaDe(temas[0])).toHaveCount(1)
  await expect(filaDe(temas[0]).locator('button')).toHaveCount(1)
  await expect(filaDe(temas[0])).not.toContainText(AUTODIDACTA_PROGRESO.yaArriba)
  await reforzar.scrollIntoViewIfNeeded()
  await foto(alumna1, '05c-l25-reforzar-390')

  let cuerpo: { topics?: { name: string }[]; autodidactaTipo?: string } | null = null
  await alumna1.route('**/api/generate-quiz', async (ruta) => {
    cuerpo = JSON.parse(ruta.request().postData() ?? '{}')
    await ruta.abort()
  })
  await alumna1.getByRole('button', { name: V.practicar }).click()
  await expect.poll(() => cuerpo, { timeout: 30_000 }).not.toBeNull()
  expect(cuerpo!.topics!.map((t) => t.name)).toEqual(sugeridos)
  expect(cuerpo!.autodidactaTipo).toBe('practica')
  await alumna1.unroute('**/api/generate-quiz')
})

test('4 · la fila de la docente sigue mostrando solo a la que comparte', async () => {
  test.setTimeout(120_000)
  await docente.setViewportSize(DOCENTE_VP)
  await docente.goto(`/teacher/institucion/seguimiento?curso=${cursoId}`)
  await expect(contenido(docente).locator('[data-comparten]')).toHaveText(S.comparten(1), { timeout: 60_000 })
  await expect(docente.locator(`[data-alumno="${materia1}"]:visible`).getByRole('rowheader', { name: ALUMNA1_NOMBRE })).toBeVisible()
  await expect(docente.getByText(ALUMNA2_NOMBRE)).toHaveCount(0)
  // La sugerencia no sumó nada: no hay quién-la-practicó ni conteos nuevos.
  const principal = (await docente.locator('main').innerText()).toLowerCase()
  expect(principal).not.toMatch(/la practicaron|\d+ (la )?practicaron|\d+ lo ven/)
  await foto(docente, '06-docente-seguimiento-1366')
})

test('5 · a los 7 días y 1 minuto ya no está', async () => {
  test.setTimeout(120_000)
  const sql = await sqlPromesa
  await sql`UPDATE cursos_institucion SET sugerida_el = NOW() - INTERVAL '7 days 1 minute' WHERE id = ${cursoId}`
  const api = await (await alumna2.request.get(`/api/autodidacta/${materia2}/curso`)).json()
  expect(api.sugerencia).toBeUndefined()
  await alumna2.goto(`/autodidacta/${materia2}`)
  await expect(alumna2.getByRole('heading', { name: C.consentimiento.titulo(CURSO) })).toBeVisible({ timeout: 60_000 })
  await expect(alumna2.locator('[data-sugerencia-del-docente]')).toHaveCount(0)
  await docente.goto(`/teacher/institucion/seguimiento?curso=${cursoId}`)
  await expect(bloqueDeLaDocente()).toBeVisible({ timeout: 60_000 })
  await expect(docente.locator('[data-sugerencia-vigente]')).toHaveCount(0)
  // Un minuto antes de los 7 días, todavía vale.
  await sql`UPDATE cursos_institucion SET sugerida_el = NOW() - INTERVAL '6 days 23 hours 59 minutes' WHERE id = ${cursoId}`
  expect((await (await alumna2.request.get(`/api/autodidacta/${materia2}/curso`)).json()).sugerencia.temas).toEqual(sugeridos)
})

test('6 · «Quitar sugerencia» la saca en el momento', async () => {
  test.setTimeout(120_000)
  await docente.goto(`/teacher/institucion/seguimiento?curso=${cursoId}`)
  await expect(docente.locator('[data-sugerencia-vigente]')).toBeVisible({ timeout: 60_000 })
  await docente.getByRole('button', { name: Q.quitar, exact: true }).click()
  await expect(docente.getByText(Q.quitada)).toBeVisible({ timeout: 30_000 })
  await expect(docente.locator('[data-sugerencia-vigente]')).toHaveCount(0)
  await expect(docente.getByRole('button', { name: /^Deshacer/ })).toBeVisible()
  for (const [alumna, materia] of [[alumna1, materia1], [alumna2, materia2]] as const) {
    const api = await (await alumna.request.get(`/api/autodidacta/${materia}/curso`)).json()
    expect(api.sugerencia).toBeUndefined()
    await alumna.goto(`/autodidacta/${materia}`)
    await expect(alumna.getByRole('heading', { name: C.consentimiento.titulo(CURSO) })).toBeVisible({ timeout: 60_000 })
    await expect(alumna.locator('[data-sugerencia-del-docente]')).toHaveCount(0)
  }
  const sql = await sqlPromesa
  const [fila] = (await sql`SELECT sugerencia, sugerida_el FROM cursos_institucion WHERE id = ${cursoId}`) as { sugerencia: unknown; sugerida_el: unknown }[]
  expect(fila.sugerencia).toBeNull()
  expect(fila.sugerida_el).toBeNull()

  // CJ4 · «Deshacer» la vuelve a poner con los mismos temas y la alumna la ve de nuevo.
  await docente.getByRole('button', { name: /^Deshacer/ }).click()
  await expect(docente.locator('[data-sugerencia-vigente]')).toBeVisible({ timeout: 30_000 })
  await expect(docente.getByRole('button', { name: /^Deshacer/ })).toHaveCount(0)
  const api2 = await (await alumna1.request.get(`/api/autodidacta/${materia1}/curso`)).json()
  expect(api2.sugerencia.temas).toEqual(sugeridos)
  await alumna1.goto(`/autodidacta/${materia1}`)
  await expect(alumna1.locator('[data-sugerencia-del-docente]')).toBeVisible({ timeout: 60_000 })
  // Se deja como estaba para el paso 7.
  await docente.getByRole('button', { name: Q.quitar, exact: true }).click()
  await expect(docente.getByText(Q.quitada)).toBeVisible({ timeout: 30_000 })
})

test('7 · con el curso cerrado no aparece y la ruta de la docente da 404', async () => {
  test.setTimeout(120_000)
  // Se sugiere de nuevo por la ruta, se cierra el curso y ya no hay nada que ver.
  const ok = await docente.request.put(`/api/teacher/institucion/cursos/${cursoId}/sugerencia`, { data: { temas: [] } })
  expect(ok.status(), 'cero temas: 400').toBe(400)
  const sql = await sqlPromesa
  const [id0] = (await sql`SELECT temario FROM programas_compartidos WHERE id = ${programaId}`) as { temario: { id?: string; topics?: { id?: string }[] }[] }[]
  const primero = id0.temario[0]?.topics?.[0]?.id ?? 'ad-u-1-t-1'
  const puesto = await docente.request.put(`/api/teacher/institucion/cursos/${cursoId}/sugerencia`, { data: { temas: [primero] } })
  expect(puesto.status()).toBe(200)
  const inventado = await docente.request.put(`/api/teacher/institucion/cursos/${cursoId}/sugerencia`, { data: { temas: ['id-que-no-existe'] } })
  expect(inventado.status(), 'un id fuera del temario: 400').toBe(400)
  // CL2 · Salir del curso saca la sugerencia en el momento (alumna1 ya decidió y practicó: la dibuja la página bajo el título).
  await alumna1.goto(`/autodidacta/${materia1}`)
  await expect(alumna1.locator('[data-sugerencia-del-docente]')).toHaveCount(1, { timeout: 60_000 })
  await alumna1.getByRole('button', { name: C.consentimiento.salir }).click()
  await alumna1.getByRole('button', { name: C.consentimiento.salirConfirmar }).click()
  await expect(alumna1.locator('[data-salio-del-curso]')).toBeVisible({ timeout: 30_000 })
  await expect(alumna1.locator('[data-sugerencia-del-docente]')).toHaveCount(0)
  expect((await alumna2.request.get(`/api/autodidacta/${materia2}/curso`)).status()).toBe(200)

  const cerrado = await docente.request.patch(`/api/teacher/institucion/cursos/${cursoId}`, { data: { accion: 'cerrar' } })
  expect(cerrado.status()).toBe(200)
  expect((await docente.request.put(`/api/teacher/institucion/cursos/${cursoId}/sugerencia`, { data: { temas: [primero] } })).status()).toBe(404)
  expect((await docente.request.delete(`/api/teacher/institucion/cursos/${cursoId}/sugerencia`)).status()).toBe(404)
  // La alumna ya no está en un curso: su materia no muestra bloque.
  await alumna2.goto(`/autodidacta/${materia2}`)
  await expect(alumna2.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 60_000 })
  await expect(alumna2.locator('[data-sugerencia-del-docente]')).toHaveCount(0)
  expect((await (await alumna2.request.get(`/api/autodidacta/${materia2}/curso`)).json()).curso).toBeNull()
  // La alumna no llega a la ruta: proxy.ts corta /api/teacher/* para ALUMNO con 403 (la ruta, sin sesión de docente, da 401).
  expect((await alumna2.request.put(`/api/teacher/institucion/cursos/${cursoId}/sugerencia`, { data: { temas: [primero] } })).status()).toBe(403)
})
