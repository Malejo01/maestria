import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { contenido, sqlDeStaging } from './ayudas'
import { BASE, esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { llegarA } from './portal-ayudas'
import { AUTODIDACTA } from '../lib/textos'

/**
 * COM6b · «¿Cómo te fue?» en la materia del portal, con un invitado y SIN IA (USD 0).
 * Plan: docs/tandas/tanda-com-2026-12-22-plan-com3-8.md, «COM6b».
 *
 * Usa un instituto propio `stg-com6b-<sufijo>` (portal prendido, un programa publicado y un calendario ficticio con una mesa que terminó
 * AYER): lo crea y lo borra el spec, así no toca el Instituto Demo ni hay un calendario que devolver.
 *
 *   1. El invitado `stg-com6-2-<sufijo>` entra al portal de ese instituto y abre la materia. Sin resultados: no hay tarjeta.
 *   2. Se le siembra un resultado de antes de la mesa: al volver (goto), la tarjeta está con «Aprobé», «No aprobé» y «No rendí»
 *      (y no «Todavía no rendí»), a 390 sin desborde y con axe sin serious ni critical.
 *   3. «No rendí» guarda `no_rendi` con el turno = nombre de la mesa (consulta de solo lectura del spec), da las gracias, no pide fecha
 *      ni llama al PATCH de archivar; al recargar la tarjeta se fue. Una materia que no es suya da 401.
 *   4. IA en 0: `ai_usage_log` sin filas del invitado (se cuenta por `user_id` ANTES de borrar) y ninguna ruta de IA pedida.
 *   5. Limpieza por id: el invitado, su materia, el programa y el instituto; después quedan 0 filas.
 *
 * Antes de correr, en staging: las migraciones 081 y 082 (`npx tsx scripts/run-migration-08N.ts --env=staging`), el servidor de staging
 * (`npm run dev:staging`, con MAESTRIA_PORTAL_INSTITUCION=1). Además corren `bv-portal` y `cw3-repaso-en-el-portal`.
 *
 *   E2E_BASE=http://localhost:3000 npx playwright test e2e/com6b-como-te-fue-en-el-portal.spec.ts --workers=1 --retries=0
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.describe.configure({ mode: 'serial' })

const SUFIJO = Date.now().toString(36)
const SLUG = `stg-com6b-${SUFIJO}`
const NOMBRE_INSTITUTO = `Instituto Prueba COM6b ${SUFIJO}`
const CARRERA = 'Carrera Ficticia COM6b'
const MATERIA = `Análisis Ficticio COM6b ${SUFIJO}`
const NOMBRE_INVITADO = `stg-com6-2-${SUFIJO}`
const NOMBRE_MESA = `Mesa ficticia COM6b ${SUFIJO}`
const UNIDADES = [{ id: 'u-1', name: 'Unidad 1: Límites', topics: [{ id: 'u-1-t-1', name: 'Límite finito' }, { id: 'u-1-t-2', name: 'Continuidad' }] }]
const GRAVES = new Set(['serious', 'critical'])
const C = AUTODIDACTA.comoTeFue

/** Un día argentino «AAAA-MM-DD» corrido `dias` días respecto de hoy. */
function diaAR(dias: number): string {
  const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' })
  const [a, m, d] = hoy.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10)
}

const pedidosDeIA: string[] = []
const pedidosDeArchivar: string[] = []

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>
let sql: Sql | undefined
let contexto: BrowserContext
let page: Page
let hayLas081y082 = false
let institutoId = 0
let programaId = 0
let materiaId = 0
let invitadoId = ''
let filasDeIA: number | null = null

const tarjeta = () => contenido(page).locator('[data-como-te-fue]')
const respuestasDelInvitado = async () =>
  (await sql!`SELECT resultado, turno FROM resultados_de_examen WHERE user_id = ${invitadoId} AND materia_id = ${materiaId}`) as { resultado: string; turno: string }[]

/** Borra todo lo de la corrida, por id (mejor esfuerzo; sirve también si un caso falló). */
async function limpiar() {
  if (!sql) return
  // Por el id guardado (si el caso 1 llegó a leerlo) y, además, por el nombre.
  const porNombre = (await sql`SELECT id FROM users WHERE name = ${NOMBRE_INVITADO} AND is_guest = TRUE`) as { id: string }[]
  const ids = new Set([...porNombre.map((f) => f.id), ...(invitadoId ? [invitadoId] : [])])
  for (const id of ids) {
    await sql`DELETE FROM resultados_de_examen WHERE user_id = ${id}`.catch(() => undefined)
    await sql`DELETE FROM ai_usage_log WHERE user_id = ${id}`.catch(() => undefined)
    await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${id}`.catch(() => undefined)
    await sql`DELETE FROM teacher_programs WHERE user_id = ${id} AND personal = TRUE`.catch(() => undefined)
    await sql`DELETE FROM users WHERE id = ${id} AND is_guest = TRUE`.catch(() => undefined)
  }
  if (programaId) await sql`DELETE FROM programas_compartidos WHERE id = ${programaId}`.catch(() => undefined)
  if (institutoId) await sql`DELETE FROM instituciones WHERE id = ${institutoId}`.catch(() => undefined)
}

test.beforeAll(async ({ browser }) => {
  sql = await sqlDeStaging().catch(() => undefined)
  if (!sql) return
  // Limpieza ANTES de contar: una corrida anterior cortada no puede contaminar los conteos.
  await limpiar()
  const [tablas] = (await sql`
    SELECT (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'instituciones' AND column_name = 'calendario' LIMIT 1) AS c081,
           to_regclass('resultados_de_examen') AS t082
  `) as { c081: number | null; t082: string | null }[]
  hayLas081y082 = Boolean(tablas?.c081 && tablas?.t082)
  if (hayLas081y082) {
    const calendario = [{ tipo: 'mesa', nombre: NOMBRE_MESA, desde: diaAR(-12), hasta: diaAR(-1) }]
    const [inst] = (await sql`
      INSERT INTO instituciones (nombre, slug, descripcion, portal_activo, calendario)
      VALUES (${NOMBRE_INSTITUTO}, ${SLUG}, '', TRUE, ${JSON.stringify(calendario)}::jsonb)
      RETURNING id
    `) as { id: number }[]
    institutoId = Number(inst.id)
    const [prog] = (await sql`
      INSERT INTO programas_compartidos (slug, nombre, carrera, anio, nivel, temario, estado, creado_por, publicado_el, institucion_id)
      VALUES (${`c6b${SUFIJO}`.slice(0, 15)}, ${MATERIA}, ${CARRERA}, 1, 'Superior', ${JSON.stringify(UNIDADES)}::jsonb, 'publicado', ${`stg-com6b-${SUFIJO}`}, NOW(), ${institutoId})
      RETURNING id
    `) as { id: number }[]
    programaId = Number(prog.id)
  }
  contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', reducedMotion: 'reduce' })
  page = await contexto.newPage()
  page.on('request', (r) => {
    const ruta = new URL(r.url()).pathname
    if (/\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/.test(ruta)) pedidosDeIA.push(`${r.method()} ${ruta}`)
    if (r.method() === 'PATCH' && /\/api\/autodidacta\/\d+$/.test(ruta)) pedidosDeArchivar.push(`${r.method()} ${ruta}`)
  })
  // Defensa: si algo llegara a una ruta de IA, no sale (y el caso 4 lo anota).
  await page.route(/\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/, (ruta) => ruta.abort('blockedbyclient'))
})

test.afterAll(async () => {
  try {
    await limpiar()
  } finally {
    await contexto?.close()
  }
})

test('1 · el invitado entra al portal del instituto propio; sin resultados no hay tarjeta', async () => {
  test.skip(!sql || !hayLas081y082, 'Falta la 081 o la 082 en staging (scripts/run-migration-081.ts y 082, con --env=staging)')
  const respuesta = await page.goto(`/i/${SLUG}`)
  expect(respuesta?.status(), 'la portada devolvió 404: falta MAESTRIA_PORTAL_INSTITUCION=1 en el servidor de staging').toBe(200)
  await esperarHidratacion(page)
  await llegarA(page, MATERIA, { carreras: [CARRERA] })
  await page.getByRole('button', { name: new RegExp(`^${MATERIA}`) }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel('Tu nombre', { exact: true }).fill(NOMBRE_INVITADO)
  await dialogo.getByRole('button', { name: `Entrar a ${MATERIA}`, exact: true }).click()
  await page.waitForURL(/\/autodidacta\/\d+$/, { timeout: 60_000 })
  materiaId = Number(page.url().match(/autodidacta\/(\d+)/)?.[1])
  expect(materiaId).toBeGreaterThan(0)
  await expect(page.getByRole('heading', { name: 'Elegí qué practicar' })).toBeVisible()
  const [m] = (await sql!`SELECT user_id FROM teacher_programs WHERE id = ${materiaId}`) as { user_id: string }[]
  invitadoId = m.user_id
  expect(invitadoId).toBeTruthy()
  // Sin resultados todavía: la mesa terminó, pero la materia no se usó antes.
  await expect(tarjeta()).toHaveCount(0)
})

test('2 · con un resultado de antes de la mesa: la tarjeta aparece con los tres botones (390, axe)', async () => {
  test.skip(!invitadoId, 'depende del caso 1')
  await sql!`
    INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el)
    VALUES (${invitadoId}, ${materiaId}, 'practica', '[]'::jsonb, ${`${diaAR(-4)}T15:00:00Z`})
  `
  await page.goto(`/autodidacta/${materiaId}`)
  await esperarHidratacion(page)
  await expect(tarjeta().getByRole('heading', { name: C.titulo })).toBeVisible({ timeout: 30_000 })
  for (const boton of [C.portal.aprobe, C.portal.noAprobe, C.portal.noRendi]) {
    await expect(tarjeta().getByRole('button', { name: boton, exact: true })).toBeVisible()
  }
  await expect(tarjeta().getByRole('button', { name: C.todaviaNoRendi, exact: true })).toHaveCount(0)
  expect(await respuestasDelInvitado(), 'sin contestar no hay fila').toEqual([])

  const { ancho, visible } = await page.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
  expect(ancho, 'desborde horizontal a 390').toBeLessThanOrEqual(visible)
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
  expect(violations.filter((v) => GRAVES.has(String(v.impact))).map((v) => `${v.impact} · ${v.id}`), 'axe').toEqual([])
})

test('3 · «No rendí» guarda con el turno de la mesa, da las gracias, no archiva ni pide fecha; al recargar la tarjeta se fue', async () => {
  test.skip(!invitadoId, 'depende del caso 1')
  await tarjeta().getByRole('button', { name: C.portal.noRendi, exact: true }).click()
  // El texto visible es aria-hidden: lo dice el Anuncio (role=status).
  await expect(tarjeta().getByRole('status').filter({ hasText: C.portal.gracias })).toBeAttached({ timeout: 30_000 })
  await expect(tarjeta().getByText(AUTODIDACTA.comoTeFue.fechaNueva)).toHaveCount(0)
  expect(await respuestasDelInvitado()).toEqual([{ resultado: 'no_rendi', turno: NOMBRE_MESA }])
  expect(pedidosDeArchivar, 'el portal no archiva').toEqual([])

  // Una materia que no es suya (o que no existe) da 401 al invitado, y no escribe nada.
  const ajena = await page.request.post(`/api/autodidacta/${materiaId + 1_000_000}/como-te-fue`, { data: { resultado: 'aprobe' } })
  expect(ajena.status()).toBe(401)
  expect((await respuestasDelInvitado()).length).toBe(1)

  await page.goto(`/autodidacta/${materiaId}`)
  await esperarHidratacion(page)
  await expect(page.getByRole('heading', { name: 'Elegí qué practicar' })).toBeVisible({ timeout: 30_000 })
  await expect(tarjeta()).toHaveCount(0)
})

test('4 · la IA en 0: ni filas de uso del invitado ni rutas de IA pedidas', async () => {
  test.skip(!invitadoId, 'depende del caso 1')
  // Se cuenta por user_id ANTES de borrar nada.
  const [{ n }] = (await sql!`SELECT COUNT(*)::int AS n FROM ai_usage_log WHERE user_id = ${invitadoId}`) as unknown as { n: number }[]
  filasDeIA = n
  expect(filasDeIA, 'ai_usage_log').toBe(0)
  expect(pedidosDeIA, 'rutas de IA pedidas').toEqual([])
})

test('5 · limpieza por id: el invitado, su materia, el programa y el instituto se borran, 0 filas después', async () => {
  test.skip(!sql, 'sin base de staging')
  await limpiar()
  const [u] = (await sql!`SELECT COUNT(*)::int AS n FROM users WHERE name = ${NOMBRE_INVITADO}`) as { n: number }[]
  expect(u.n).toBe(0)
  if (invitadoId) {
    const [r] = (await sql!`SELECT COUNT(*)::int AS n FROM resultados_de_examen WHERE user_id = ${invitadoId}`) as { n: number }[]
    const [p] = (await sql!`SELECT COUNT(*)::int AS n FROM teacher_programs WHERE user_id = ${invitadoId}`) as { n: number }[]
    expect([r.n, p.n]).toEqual([0, 0])
  }
  if (institutoId) {
    const [i] = (await sql!`SELECT COUNT(*)::int AS n FROM instituciones WHERE id = ${institutoId}`) as { n: number }[]
    expect(i.n).toBe(0)
  }
})
