import { expect, test, type APIRequestContext } from '@playwright/test'
import { CURSOS_INSTITUTO, PORTAL, TOPES } from '../lib/textos'
import { contenido, sqlDeStaging } from './ayudas'
import { HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { BASE } from './base'

/**
 * COM1a + COM1b · Los topes por IP del portal y del link del curso, con el Instituto Demo de staging y el portal prendido.
 * El contador vive en la memoria del dev server: cada corrida usa IPs de documentación (198.51.100.x) sin repetir, por `x-real-ip`.
 *
 *   A. 150 `POST /api/i/instituto-demo/entrar` con `{ nombre: '' }`: cada uno da 400 `needsName` (no crea nada, pero cuenta).
 *      El 151 da 429 con el texto del portal. Con otra IP, un alta real (`stg-com1-1`) da 200.
 *   B. 200 `GET /i/instituto-demo/c/<token inventado>` dan «Este link no sirve» (404). El 201 da 429 con `TOPES.vasMuyRapido`.
 *   C. La IA queda en 0: `ai_usage_log` no cambia. Se mide ANTES de la limpieza, porque sus filas se van en cascada con el usuario.
 *
 * Limpieza: el invitado `stg-com1-1` (y lo que cuelga) se borra en el `afterAll`, aunque falle un caso.
 * Además de este spec corren `bv-portal`, `cx1-del-portal-al-curso` y `dd3-link-que-no-sirve`.
 *
 *   E2E_BASE=http://localhost:3000 npx playwright test e2e/com1-topes-del-portal.spec.ts --workers=1 --retries=0   (con `npm run dev:staging`)
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.describe.configure({ mode: 'serial' })

const SLUG = 'instituto-demo'
const NOMBRE_DEL_ALTA = 'stg-com1-1'
const TOKEN = `stg-com1-${Date.now().toString(36)}`
const T = CURSOS_INSTITUTO.sumarse.linkNoSirve

// Una IP de documentación por uso, distinta en cada corrida (el último octeto sale del reloj, el tercero de un contador).
const BASE_IP = Date.now() % 200
let usadas = 0
const ipUnica = () => `198.51.100.${(BASE_IP + usadas++ * 17) % 250 + 1}`

let sql: Awaited<ReturnType<typeof sqlDeStaging>>
let iaAntes = -1
const filasDeIA = async () => Number(((await sql`SELECT COUNT(*)::int AS n FROM ai_usage_log`) as { n: number }[])[0].n)
const usuariosCom1 = async () =>
  Number(((await sql`SELECT COUNT(*)::int AS n FROM users WHERE name LIKE 'stg-com1-%'`) as { n: number }[])[0].n)

async function borrarAltas() {
  await sql`DELETE FROM teacher_programs WHERE user_id IN (SELECT id FROM users WHERE name LIKE 'stg-com1-%')`.catch(() => {})
  await sql`DELETE FROM users WHERE name LIKE 'stg-com1-%'`.catch((e: unknown) => console.warn('No pude borrar el alta stg-com1-:', String(e)))
}

test.beforeAll(async () => {
  sql = await sqlDeStaging()
  iaAntes = await filasDeIA()
  await borrarAltas()
})
test.afterAll(async () => {
  await borrarAltas()
  expect(await usuariosCom1(), 'quedaron usuarios stg-com1-').toBe(0)
})

const entrar = (request: APIRequestContext, ip: string, nombre: string) =>
  request.post(`${BASE}/api/i/${SLUG}/entrar`, { headers: { 'x-real-ip': ip, 'content-type': 'application/json' }, data: { nombre } })

test('A · entrar al portal: 150 por hora por IP, el 151 recibe 429 con el texto del portal; otra IP entra', async ({ playwright }) => {
  test.setTimeout(240_000)
  const request = await playwright.request.newContext()
  const ip = ipUnica()
  const antes = await usuariosCom1()
  for (let i = 1; i <= 150; i++) {
    const r = await entrar(request, ip, '')
    expect(r.status(), `pedido ${i}`).toBe(400)
    expect((await r.json()).needsName, `pedido ${i}`).toBe(true)
  }
  expect(await usuariosCom1(), 'los 400 no crean filas').toBe(antes)

  const corte = await entrar(request, ip, '')
  expect(corte.status()).toBe(429)
  expect((await corte.json()).error).toBe(PORTAL.errores.tope)

  const otra = await entrar(request, ipUnica(), NOMBRE_DEL_ALTA)
  expect(otra.status(), 'otra IP no se ve afectada').toBe(200)
  expect(await usuariosCom1()).toBe(antes + 1)
  await request.dispose()
})

test('B · el link del curso: 200 vistas por hora por IP, la 201 recibe 429 con «Vas muy rápido»', async ({ playwright, browser }) => {
  // 200 renders enteros de la página en el dev server (~0,6 s cada uno): el tope de 120 s del proyecto no alcanza.
  test.setTimeout(300_000)
  const request = await playwright.request.newContext()
  const ip = ipUnica()
  const ruta = `${BASE}/i/${SLUG}/c/${TOKEN}`
  for (let i = 1; i <= 200; i++) {
    const r = await request.get(ruta, { headers: { 'x-real-ip': ip } })
    expect(r.status(), `vista ${i}`).toBe(404)
    if (i === 1 || i === 200) expect(await r.text(), `vista ${i}`).toContain(T.titulo)
  }
  const corte = await request.get(ruta, { headers: { 'x-real-ip': ip } })
  expect(corte.status()).toBe(429)
  expect(await corte.text()).toBe(TOPES.vasMuyRapido)
  await request.dispose()

  // La página «Este link no sirve», vista en un navegador con una IP fresca: el h1 está en el contenido, no en la copia oculta.
  const contexto = await browser.newContext({ baseURL: BASE, extraHTTPHeaders: { 'x-real-ip': ipUnica() } })
  const page = await contexto.newPage()
  await page.goto(`/i/${SLUG}/c/${TOKEN}`)
  await expect(contenido(page).getByRole('heading', { level: 1, name: T.titulo })).toBeVisible()
  await contexto.close()
})

test('C · la IA quedó en 0: ni filas nuevas ni filas del alta, medido antes de borrar al invitado', async () => {
  expect(await filasDeIA(), 'ai_usage_log cambió').toBe(iaAntes)
  const [r] = (await sql`SELECT COUNT(*)::int AS n FROM ai_usage_log WHERE user_id IN (SELECT id FROM users WHERE name LIKE 'stg-com1-%')`) as { n: number }[]
  expect(r.n, 'el alta stg-com1- tiene filas en ai_usage_log').toBe(0)
})
