import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BANCO_DEL_PROGRAMA as T } from '../lib/textos'
import { fechaHoraCortaAR, horaAR } from '../lib/fecha-ar'
import { formatearUsd } from '../lib/gasto-ia'
import { temasDelPrograma } from '../lib/programas-compartidos-banco'
import { BASE } from './base'

/**
 * COM2g · La sección «Banco de preguntas» de /admin/programas/[clave] (docs/tandas/tanda-com-2026-12-22-plan.md, «COM2g»).
 * IA EN 0: este e2e NUNCA toca «Confirmar y armar» y vigila que no salga ningún POST al banco.
 *
 * Supone la siembra de COM2d (`scripts/seed-staging-banco-demo.ts`): «Probabilidad y Estadística» del Instituto Demo (`demoprobab`),
 * unidad 1 con 12 preguntas activas en «Medidas de tendencia central» y 12 en «Medidas de dispersión». La unidad 2 puede estar vacía.
 *
 * Exige :3000 con `npm run dev:staging`, la 080 corrida en staging y, puestas por el lead al levantar el servidor (nunca en .env.local):
 *   MAESTRIA_BANCO_DEL_PROGRAMA=1, MAESTRIA_BANCO_TOPE_USD_POR_LOTE=<n> y ADMIN_EMAILS con stg-admin-qa@staging.invalid.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/com2g-banco-en-admin.spec.ts --workers=1
 *
 * L9-3 suma: los estados del último lote (L9-1), el POST que se rompe (interceptado) y «Reactivar» (COM9d). El «sin margen» (L9-2)
 * va en `e2e/l9-3-sin-margen.spec.ts`, en una segunda pasada.
 *
 * Escribe: retira preguntas de la siembra (y las deja `activa` en `afterAll`), y siembra lotes en `banco_programa_lotes` a nombre de
 * una cuenta `stg-l9-…`, que se borran por id junto con la cuenta. `ai_usage_log` se cuenta antes y después (antes de limpiar).
 */
const ADMIN_ID = 'stg-admin-qa'
const SLUG = 'demoprobab'
const GRAVES = new Set(['serious', 'critical'])
const ANCHOS = [
  { nombre: '1280', ancho: 1280, alto: 900 },
  { nombre: '390', ancho: 390, alto: 844 },
]

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let ctx: BrowserContext
let admin: Page
let programaId = 0
const retiradas: number[] = []
const pedidosAlBanco: string[] = []
/** L9-3 · Quién «pidió» los lotes sembrados (la FK de `pedido_por`): una cuenta ficticia, sin gasto propio en `ai_usage_log`. */
const PIDE_ID = `stg-l9-lote-${Date.now().toString(36)}`
const lotesSembrados: number[] = []
let usoAntes = -1
let claves: string[] = []

async function usoDeIA(): Promise<number> {
  const sql = await sqlPromesa
  const [f] = (await sql`SELECT COUNT(*)::int AS n FROM ai_usage_log`) as { n: number }[]
  return Number(f.n)
}

/** Siembra un lote como lo deja la ruta. Devuelve cuándo empezó (ISO), para comparar con lo que se lee en pantalla. */
async function sembrarLote(l: { unidad: number; estado: 'corriendo' | 'terminado' | 'fallido'; haceSegundos: number; nuevas?: number; gastado?: number }): Promise<string> {
  const sql = await sqlPromesa
  const [f] = (await sql`
    INSERT INTO banco_programa_lotes (programa_id, unidad_clave, pedido_por, estimado_usd, tope_usd, gastado_usd, preguntas_nuevas, estado, empezado_el, terminado_el)
    VALUES (${programaId}, ${claves[l.unidad - 1]}, ${PIDE_ID}, 0.1, 0.5, ${l.gastado ?? 0}, ${l.nuevas ?? 0}, ${l.estado},
            NOW() - make_interval(secs => ${l.haceSegundos}), CASE WHEN ${l.estado}::text = 'corriendo' THEN NULL ELSE NOW() END)
    RETURNING id, empezado_el
  `) as { id: number; empezado_el: string | Date }[]
  lotesSembrados.push(Number(f.id))
  return new Date(f.empezado_el).toISOString()
}

async function borrarLotesSembrados() {
  if (lotesSembrados.length === 0) return
  const sql = await sqlPromesa
  await sql`DELETE FROM banco_programa_lotes WHERE id = ANY(${lotesSembrados}::int[]) AND programa_id = ${programaId}`
  lotesSembrados.length = 0
}

async function sinDesborde(p: Page, donde: string) {
  const { ancho, visible } = await p.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
  expect(ancho, `${donde}: scrollWidth ${ancho} > clientWidth ${visible}`).toBeLessThanOrEqual(visible)
}

async function sinGraves(p: Page, donde: string) {
  const { violations } = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
  expect(violations.filter((v) => GRAVES.has(String(v.impact))).map((v) => `${v.impact} · ${v.id}`), `${donde}: axe`).toEqual([])
}

async function lotes(): Promise<number> {
  const sql = await sqlPromesa
  const [f] = (await sql`SELECT COUNT(*)::int AS n FROM banco_programa_lotes WHERE programa_id = ${programaId}`) as { n: number }[]
  return Number(f.n)
}

async function abrirLaSeccion(ancho: { ancho: number; alto: number }) {
  await admin.setViewportSize({ width: ancho.ancho, height: ancho.alto })
  await admin.goto(`/admin/programas/${SLUG}`)
  const seccion = contenido(admin).locator('[data-banco-del-programa]')
  await expect(seccion).toBeVisible({ timeout: 60_000 })
  return seccion
}

test.beforeAll(async ({ browser }) => {
  const sql = await sqlPromesa
  const filas = (await sql`SELECT id, temario FROM programas_compartidos WHERE slug = ${SLUG}`) as { id: number; temario: unknown }[]
  if (filas.length === 0) throw new Error(`Falta el programa «${SLUG}»: corré la siembra de COM2d (scripts/seed-staging-banco-demo.ts).`)
  programaId = Number(filas[0].id)
  claves = [...new Set(temasDelPrograma(typeof filas[0].temario === 'string' ? JSON.parse(filas[0].temario) : filas[0].temario).map((t) => t.unidadClave))]
  if (claves.length < 2) throw new Error(`«${SLUG}» tiene que tener 2 unidades o más.`)
  const [corriendo] = (await sql`SELECT id FROM banco_programa_lotes WHERE programa_id = ${programaId} AND estado = 'corriendo'`) as { id: number }[]
  if (corriendo) throw new Error(`Hay un lote «corriendo» ajeno (#${corriendo.id}) en «${SLUG}»: no se siembra encima.`)
  await sql`INSERT INTO users (id, email, name, is_onboarded, created_at, updated_at) VALUES (${PIDE_ID}, ${`${PIDE_ID}@example.com`}, ${PIDE_ID}, true, NOW(), NOW())`
  usoAntes = await usoDeIA()
  ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 900 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  await sinPrimeraVez(ctx)
  admin = await ctx.newPage()
  admin.on('request', (r) => {
    if (new URL(r.url()).pathname.endsWith(`/api/admin/programas/${SLUG}/banco`) && r.method() === 'POST') pedidosAlBanco.push(r.url())
  })
  await entrarConId(admin, ADMIN_ID)
})

test.afterAll(async () => {
  await ctx?.close().catch(() => {})
  const sql = await sqlPromesa
  try {
    // Contado ANTES de borrar la cuenta sembrada (su `ai_usage_log` se iría en cascada).
    if (usoAntes >= 0) expect(await usoDeIA(), 'IA en 0: `ai_usage_log` cambió durante el spec').toBe(usoAntes)
  } finally {
    await borrarLotesSembrados().catch((e) => console.log('[com2g] no se pudieron borrar los lotes sembrados:', String(e).slice(0, 160)))
    await sql`DELETE FROM users WHERE id = ${PIDE_ID}`.catch((e) => console.log('[com2g] no se pudo borrar la cuenta sembrada:', String(e).slice(0, 160)))
    if (retiradas.length > 0) {
      await sql`UPDATE banco_programa_preguntas SET estado = 'activa', retirada_motivo = NULL WHERE id = ANY(${retiradas}::int[]) AND programa_id = ${programaId}`.catch((e) =>
        console.log('[com2g] no se pudo reactivar lo retirado:', String(e).slice(0, 160)),
      )
    }
  }
})

for (const a of ANCHOS) {
  test(`a ${a.nombre}: el stock de la unidad 1 dice 12 y 12, sin desborde y con axe limpio`, async () => {
    const seccion = await abrirLaSeccion(a)
    const unidad1 = seccion.locator('[data-unidad="1"]')
    await expect(unidad1.getByText(T.stock(12, 0))).toHaveCount(2)
    await sinDesborde(admin, `${a.nombre} · la sección`)
    await sinGraves(admin, `${a.nombre} · la sección`)
  })

  test(`a ${a.nombre}: «Armar banco» de la unidad 2 muestra el estimado y «Cancelar» no crea ningún lote`, async () => {
    const seccion = await abrirLaSeccion(a)
    const antes = await lotes()
    await seccion.getByRole('button', { name: T.armarUnidad(2) }).click()
    const dialogo = admin.getByRole('alertdialog')
    await expect(dialogo).toBeVisible()
    const texto = (await dialogo.textContent()) ?? ''
    const caro = texto.match(/Estimado, caso caro: US\$\s*([\d.]+,\d+)/)
    expect(caro, `el diálogo no muestra el estimado: ${texto}`).not.toBeNull()
    expect(Number((caro as RegExpMatchArray)[1].replace(/\./g, '').replace(',', '.'))).toBeGreaterThan(0)
    await sinDesborde(admin, `${a.nombre} · el diálogo`)
    await sinGraves(admin, `${a.nombre} · el diálogo`)

    await dialogo.getByRole('button', { name: T.dialogo.cancelar }).click()
    await expect(dialogo).toBeHidden()
    expect(await lotes(), 'cancelar no puede crear un lote').toBe(antes)
    expect(pedidosAlBanco, 'IA en 0: ningún POST al banco').toEqual([])
  })
}

test('«Retirar» una pregunta de la siembra la saca del stock (y se reactiva al limpiar)', async () => {
  const seccion = await abrirLaSeccion(ANCHOS[0])
  const tema = seccion.locator('[data-unidad="1"] [data-tema]').first()
  await tema.locator('summary').click()
  const primera = tema.getByRole('button', { name: /^Retirar la pregunta #\d+/ }).first()
  const nombre = (await primera.getAttribute('aria-label')) ?? ''
  const id = Number(nombre.match(/#(\d+)/)?.[1])
  expect(Number.isInteger(id) && id > 0, `no pude leer el id de «${nombre}»`).toBe(true)
  retiradas.push(id)

  await primera.click()
  // C527: de a una también pide el motivo.
  await admin.getByRole('alertdialog').getByRole('radio', { name: T.varias.motivos.clave }).check()
  await admin.getByRole('alertdialog').getByRole('button', { name: T.retirar.confirmar }).click()
  await expect(seccion.getByRole('status')).toContainText(T.retirar.retirada, { timeout: 30_000 })

  const sql = await sqlPromesa
  const [f] = (await sql`SELECT estado FROM banco_programa_preguntas WHERE id = ${id}`) as { estado: string }[]
  expect(f.estado).toBe('retirada')
  await expect(seccion.locator('[data-unidad="1"] [data-tema]').first().getByText(T.stock(11, 1))).toBeVisible({ timeout: 30_000 })
  expect(pedidosAlBanco, 'IA en 0: ningún POST al banco').toEqual([])
})

// ─── L9-3 · Los estados de L9-1 ──────────────────────────────────────────────────────────────────────────────

const lineaDelLote = (estado: string, nuevas: number, gastado: number, cuando: string) => T.ultimoLote.linea(estado, nuevas, formatearUsd(gastado, 4), fechaHoraCortaAR(cuando))

for (const a of ANCHOS) {
  test(`L9-1 a ${a.nombre}: cada unidad muestra su último lote; con uno fallido se puede volver a armar`, async () => {
    try {
      // Uno viejo de la unidad 1 que no tiene que verse: manda el último.
      await sembrarLote({ unidad: 1, estado: 'fallido', haceSegundos: 7200, gastado: 0.9999 })
      const uno = await sembrarLote({ unidad: 1, estado: 'terminado', haceSegundos: 20, nuevas: 3, gastado: 0.1234 })
      const dos = await sembrarLote({ unidad: 2, estado: 'fallido', haceSegundos: 10, gastado: 0.05 })
      const seccion = await abrirLaSeccion(a)
      await expect(seccion.locator('[data-unidad="1"] [data-ultimo-lote]')).toHaveText(lineaDelLote(T.ultimoLote.estados.terminado, 3, 0.1234, uno))
      await expect(seccion.locator('[data-unidad="2"] [data-ultimo-lote]')).toHaveText(lineaDelLote(T.ultimoLote.estados.fallido, 0, 0.05, dos))
      await expect(seccion.getByRole('button', { name: T.armarUnidad(2), exact: true })).toBeVisible()
      await expect(seccion.getByRole('button', { name: T.ultimoLote.volverALeerDe(2), exact: true })).toHaveCount(0)
      await sinDesborde(admin, `${a.nombre} · último lote`)
      await sinGraves(admin, `${a.nombre} · último lote`)
    } finally {
      await borrarLotesSembrados()
    }
  })

  test(`L9-1 a ${a.nombre}: con un lote corriendo de hace 2 min no hay «Armar banco»; «Volver a leer» lo trae de vuelta cuando termina`, async () => {
    try {
      const desde = await sembrarLote({ unidad: 2, estado: 'corriendo', haceSegundos: 120 })
      const seccion = await abrirLaSeccion(a)
      await expect(seccion.locator('[data-unidad="2"] [data-ultimo-lote]')).toContainText(T.ultimoLote.estados.corriendo)
      // El lote es uno por programa: ninguna unidad ofrece armar y todas dicen desde cuándo corre.
      await expect(seccion.getByRole('button', { name: T.armar })).toHaveCount(0)
      for (let n = 1; n <= claves.length; n++) {
        await expect(seccion.locator(`[data-unidad="${n}"]`).getByText(T.ultimoLote.corriendo(horaAR(desde)), { exact: true })).toBeVisible()
        await expect(seccion.getByRole('button', { name: T.ultimoLote.volverALeerDe(n), exact: true })).toBeVisible()
      }
      await sinDesborde(admin, `${a.nombre} · lote corriendo`)
      await sinGraves(admin, `${a.nombre} · lote corriendo`)

      await borrarLotesSembrados()
      await seccion.getByRole('button', { name: T.ultimoLote.volverALeerDe(2), exact: true }).click()
      await expect(seccion.getByRole('button', { name: T.armarUnidad(2), exact: true })).toBeVisible({ timeout: 30_000 })
      await expect(seccion.getByText(T.ultimoLote.corriendo(horaAR(desde)), { exact: true })).toHaveCount(0)
    } finally {
      await borrarLotesSembrados()
    }
  })
}

/**
 * El rescate que ESCRIBE `fallido` está en la ruta, después del control del margen y justo antes de armar: no se puede disparar sin
 * lanzar un lote. Acá va lo que se ve sin pedir nada; la página no escribe.
 */
test('L9-1: un «corriendo» de hace 20 min se lee como fallido, deja volver a armar y la página no toca la fila', async () => {
  try {
    const cuando = await sembrarLote({ unidad: 2, estado: 'corriendo', haceSegundos: 1200 })
    const seccion = await abrirLaSeccion(ANCHOS[0])
    await expect(seccion.locator('[data-unidad="2"] [data-ultimo-lote]')).toHaveText(lineaDelLote(T.ultimoLote.estados.fallido, 0, 0, cuando))
    await expect(seccion.getByRole('button', { name: T.armarUnidad(2), exact: true })).toBeVisible()
    await expect(seccion.getByRole('button', { name: T.ultimoLote.volverALeerDe(2), exact: true })).toHaveCount(0)
    const sql = await sqlPromesa
    const [f] = (await sql`SELECT estado FROM banco_programa_lotes WHERE id = ${lotesSembrados[0]}`) as { estado: string }[]
    expect(f.estado).toBe('corriendo')
  } finally {
    await borrarLotesSembrados()
  }
})

test('L9-1: si el POST se corta (504, interceptado) no dice que no se gastó: avisa que puede haber gastado y vuelve a leer', async () => {
  // Pestaña aparte: el POST sale del navegador y no llega al servidor (`page.route`).
  const pagina = await ctx.newPage()
  let interceptados = 0
  let lecturas = 0
  try {
    await pagina.route(`**/api/admin/programas/${SLUG}/banco`, async (ruta) => {
      if (ruta.request().method() !== 'POST') return ruta.abort('blockedbyclient')
      interceptados += 1
      await ruta.fulfill({ status: 504, contentType: 'text/html', body: '<html><body>FUNCTION_INVOCATION_TIMEOUT</body></html>' })
    })
    await pagina.goto(`/admin/programas/${SLUG}`)
    const seccion = contenido(pagina).locator('[data-banco-del-programa]')
    await seccion.getByRole('button', { name: T.armarUnidad(2), exact: true }).click({ timeout: 60_000 })
    const dialogo = pagina.getByRole('alertdialog')
    pagina.on('request', (r) => {
      if (r.method() === 'GET' && new URL(r.url()).pathname === `/admin/programas/${SLUG}`) lecturas += 1
    })
    await dialogo.getByRole('button', { name: T.dialogo.confirmar, exact: true }).click()
    await expect(seccion.getByRole('status')).toHaveText(T.errores.sinSaber)
    await expect(dialogo).toBeHidden()
    await expect.poll(() => lecturas, { message: 'no volvió a leer la página (router.refresh)' }).toBeGreaterThan(0)
    await expect(contenido(pagina).getByText(T.errores.generico)).toHaveCount(0)
    expect(interceptados).toBe(1)
  } finally {
    await pagina.close()
  }
})

// ─── L9-3 · «Reactivar» (COM9d). Al final: si falla, no tapa lo de arriba. ────────────────────────────────────

for (const a of ANCHOS) {
  test(`COM9d a ${a.nombre}: «Reactivar» vuelve a servir la pregunta, sube el stock y el foco queda en «Ver N retiradas» o en el tema`, async () => {
    let seccion = await abrirLaSeccion(a)
    // El segundo tema de la unidad 1: el primero lo usa el caso de «Retirar».
    const clave = (await seccion.locator('[data-unidad="1"] [data-tema]').nth(1).getAttribute('data-tema')) ?? ''
    const sql = await sqlPromesa
    const activas = (await sql`
      SELECT id, huella FROM banco_programa_preguntas WHERE programa_id = ${programaId} AND tema_clave = ${clave} AND estado = 'activa' ORDER BY id
    `) as { id: number; huella: string }[]
    const [ya] = (await sql`SELECT COUNT(*)::int AS n FROM banco_programa_preguntas WHERE programa_id = ${programaId} AND tema_clave = ${clave} AND estado = 'retirada'`) as { n: number }[]
    expect(ya.n, `«${clave}» ya tiene retiradas antes de empezar`).toBe(0)
    expect(activas.length).toBeGreaterThanOrEqual(2)
    const [primera, segunda] = activas
    const total = activas.length
    retiradas.push(primera.id, segunda.id)
    await sql`UPDATE banco_programa_preguntas SET estado = 'retirada', retirada_motivo = 'stg-l9 e2e' WHERE id = ANY(${[primera.id, segunda.id]}::int[]) AND programa_id = ${programaId}`

    seccion = await abrirLaSeccion(a)
    const tema = seccion.locator(`[data-unidad="1"] [data-tema="${clave}"]`)
    const resumen = tema.locator('[data-retiradas] > summary')
    const reactivar = (p: { id: number; huella: string }) => tema.getByRole('button', { name: T.retiradas.reactivarDe(T.preguntas.clave(p.id, p.huella)), exact: true })
    const enLaBase = async (id: number) => {
      const [f] = (await sql`SELECT estado, retirada_motivo FROM banco_programa_preguntas WHERE id = ${id}`) as { estado: string; retirada_motivo: string | null }[]
      return f
    }
    await expect(tema.getByText(T.stock(total - 2, 2), { exact: true })).toBeVisible()
    await expect(resumen).toHaveText(T.retiradas.resumen(2))
    await resumen.click()
    await sinDesborde(admin, `${a.nombre} · retiradas abiertas`)
    await sinGraves(admin, `${a.nombre} · retiradas abiertas`)

    // Quedan retiradas: el foco vuelve a «Ver 1 retirada».
    await reactivar(primera).click()
    await expect(seccion.getByRole('status')).toHaveText(T.retiradas.reactivada, { timeout: 30_000 })
    await expect(tema.getByText(T.stock(total - 1, 1), { exact: true })).toBeVisible({ timeout: 30_000 })
    await expect(resumen).toHaveText(T.retiradas.resumen(1))
    await expect(resumen).toBeFocused()
    expect(await enLaBase(primera.id)).toEqual({ estado: 'activa', retirada_motivo: null })
    // Vuelve a estar entre las activas: se la puede retirar otra vez. La lista está plegada y `getByRole` no ve lo oculto.
    await tema.locator('details:not([data-retiradas]) > summary').click()
    await expect(tema.getByRole('button', { name: T.retirar.botonDe(T.preguntas.clave(primera.id, primera.huella)), exact: true })).toHaveCount(1)

    // La última: el resumen desaparece y el foco va al tema.
    await reactivar(segunda).click()
    await expect(tema.getByText(T.stock(total, 0), { exact: true })).toBeVisible({ timeout: 30_000 })
    await expect(tema.locator('[data-retiradas]')).toHaveCount(0)
    expect(await enLaBase(segunda.id)).toEqual({ estado: 'activa', retirada_motivo: null })
    await expect.soft(tema, 'sin retiradas, el foco tiene que quedar en el tema (no en <body>)').toBeFocused({ timeout: 5_000 })
    await sinDesborde(admin, `${a.nombre} · reactivadas`)
    await sinGraves(admin, `${a.nombre} · reactivadas`)
    expect(pedidosAlBanco, 'IA en 0: ningún POST al banco').toEqual([])
  })
}
