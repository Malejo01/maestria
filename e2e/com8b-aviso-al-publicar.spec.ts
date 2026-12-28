import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { PROGRAMAS_ADMIN as T } from '../lib/textos'
import { BASE } from './base'

/**
 * COM8b · Publicar una materia pedida NO manda el aviso mientras la variable esté apagada
 * (docs/tandas/tanda-com-2026-12-22-plan-com3-8.md, «COM8b»). Sin IA, sin mails.
 *
 *   1. Un helper del spec siembra en staging un borrador ficticio `stg-com8-…`, asignado al Instituto Demo, con una fila en
 *      `avisos_de_pedido` (email stg-com8-2@example.com, quien lo pidió es un invitado ficticio `stg-com8-g-…`).
 *   2. El admin ficticio (stg-admin-qa) lo publica desde /admin/programas/<id>, a 1280 px.
 *   3. Comprueba (solo lectura): el programa está publicado, NO hay fila en `mails_enviados` con tipo `materia_publicada` y el aviso
 *      sigue `pendiente`, con su email.
 *   4. Axe sin serious ni critical. Pedidos a rutas de IA: 0.
 *
 * EL ENVÍO REAL NO SE CORRE ACÁ: lo cubren los tests de `lib/pedido-de-materia-aviso-server.test.ts`. Si el lead quiere verlo una vez,
 * prende MAESTRIA_AVISO_MATERIA_PUBLICADA=1 y MAESTRIA_MAILS_ACTIVOS=1 en el servidor de staging, pone el email del pedido en
 * `delivered@resend.dev` (la dirección de prueba de Resend) y lo anota en el informe: este spec, con la variable prendida, falla a propósito.
 *
 * Necesita la 083 corrida en staging, el Instituto Demo sembrado y :3000 con `npm run dev:staging` (ADMIN_EMAILS con stg-admin-qa@staging.invalid),
 * SIN `MAESTRIA_AVISO_MATERIA_PUBLICADA`.
 *
 *   E2E_BASE=http://localhost:3000 npx playwright test e2e/com8b-aviso-al-publicar.spec.ts --workers=1
 */
const ADMIN_ID = 'stg-admin-qa'
const SUFIJO = Date.now().toString(36)
const INVITADO_ID = `stg-com8-g-${SUFIJO}`
const EMAIL_DEL_PEDIDO = 'stg-com8-2@example.com'
const NOMBRE = `stg-com8-materia-${SUFIJO}`
const GRAVES = new Set(['serious', 'critical'])
const RUTAS_DE_IA = /\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let ctx: BrowserContext
let admin: Page
let programaId = 0
const aIA: string[] = []

test.beforeAll(async ({ browser }) => {
  const sql = await sqlPromesa
  const [tabla] = (await sql`SELECT to_regclass('avisos_de_pedido') AS t`) as { t: string | null }[]
  if (!tabla?.t) throw new Error('Falta la migración 083 en staging: npx tsx scripts/run-migration-083.ts --env=staging')
  const [inst] = (await sql`SELECT id FROM instituciones WHERE slug = 'instituto-demo'`) as { id: number }[]
  if (!inst) throw new Error('Falta el Instituto Demo: npx tsx scripts/seed-staging-instituto-demo.ts --env=staging')

  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, is_guest, created_at, updated_at)
    VALUES (${INVITADO_ID}, NULL, ${`Invitado ${NOMBRE}`}, 'ALUMNO', true, true, NOW(), NOW())
    ON CONFLICT (id) DO NOTHING
  `
  const temario = [{ id: 'u-1', name: 'Unidad 1', topics: [{ id: 'u-1-t-1', name: 'Tema 1' }] }]
  const [prog] = (await sql`
    INSERT INTO programas_compartidos (nombre, carrera, anio, nivel, temario, perfil, archivo_nombre, estado, creado_por, institucion_id)
    VALUES (${NOMBRE}, 'Carrera ficticia', 2, 'Superior', ${JSON.stringify(temario)}::jsonb, '{}'::jsonb, 'stg-com8.pdf', 'borrador', 'stg-com8', ${inst.id})
    RETURNING id
  `) as { id: number }[]
  programaId = Number(prog.id)
  await sql`
    INSERT INTO avisos_de_pedido (programa_id, user_id, email, consentido_el, texto_version, estado)
    VALUES (${programaId}, ${INVITADO_ID}, ${EMAIL_DEL_PEDIDO}, NOW(), 'com8-e2e', 'pendiente')
  `

  ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 900 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  await sinPrimeraVez(ctx)
  admin = await ctx.newPage()
  admin.on('request', (r) => {
    if (RUTAS_DE_IA.test(new URL(r.url()).pathname)) aIA.push(r.url())
  })
  await entrarConId(admin, ADMIN_ID)
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await ctx?.close().catch(() => {})
  // La IA se cuenta ANTES de borrar: si la limpieza fallara, igual queda dicho cuántas rutas de IA se pidieron.
  const pedidosDeIA = [...aIA]
  if (programaId) {
    // El aviso cae con el programa (ON DELETE CASCADE); el registro de mails, si lo hubiera, cae con el invitado.
    await sql`DELETE FROM programas_compartidos WHERE id = ${programaId}`.catch((e: unknown) => console.log('[com8b] limpieza programa:', String(e).slice(0, 160)))
  }
  await sql`DELETE FROM users WHERE id = ${INVITADO_ID}`.catch((e: unknown) => console.log('[com8b] limpieza invitado:', String(e).slice(0, 160)))
  const restos = (await sql`
    SELECT (SELECT COUNT(*)::int FROM programas_compartidos WHERE id = ${programaId}) AS programas,
           (SELECT COUNT(*)::int FROM avisos_de_pedido WHERE programa_id = ${programaId}) AS avisos,
           (SELECT COUNT(*)::int FROM users WHERE id = ${INVITADO_ID}) AS usuarios
  `) as { programas: number; avisos: number; usuarios: number }[]
  expect(restos[0], 'lo sembrado después de limpiar').toEqual({ programas: 0, avisos: 0, usuarios: 0 })
  expect(pedidosDeIA, 'pedidos a rutas de IA').toEqual([])
})

test('publicar con la variable apagada no manda ningún mail y el aviso sigue pendiente', async () => {
  const sql = await sqlPromesa
  const mails = async () =>
    Number(((await sql`SELECT COUNT(*)::int AS n FROM mails_enviados WHERE tipo = 'materia_publicada' AND clave = ${`materia-${programaId}`}`) as { n: number }[])[0].n)
  expect(await mails(), 'mails antes de publicar').toBe(0)

  await admin.goto(`/admin/programas/${programaId}`)
  const publicar = contenido(admin).getByRole('button', { name: T.estado.publicar, exact: true })
  await expect(publicar).toBeVisible({ timeout: 60_000 })
  await publicar.click()
  // L19 (C403): el programa está asignado al Instituto Demo, así que dice en qué portal se ve.
  await expect(contenido(admin).getByText(T.estado.publicadoEnPortal('Instituto Demo'))).toBeVisible({ timeout: 30_000 })

  const [programa] = (await sql`SELECT estado FROM programas_compartidos WHERE id = ${programaId}`) as { estado: string }[]
  expect(programa.estado).toBe('publicado')

  // El aviso corre después de responder: se le da tiempo antes de afirmar que NO pasó nada.
  await admin.waitForTimeout(3_000)
  expect(await mails(), 'mails después de publicar, sin la variable').toBe(0)
  const [aviso] = (await sql`SELECT estado, email, enviado_el FROM avisos_de_pedido WHERE programa_id = ${programaId}`) as { estado: string; email: string | null; enviado_el: string | null }[]
  expect(aviso).toEqual({ estado: 'pendiente', email: EMAIL_DEL_PEDIDO, enviado_el: null })

  const { violations } = await new AxeBuilder({ page: admin }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
  expect(violations.filter((v) => GRAVES.has(String(v.impact))).map((v) => `${v.impact} · ${v.id}`), 'axe a 1280 px').toEqual([])
})
