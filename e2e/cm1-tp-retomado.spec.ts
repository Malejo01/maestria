import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { AUTODIDACTA, TRABAJO_PRACTICO } from '../lib/textos'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BASE } from './base'

/**
 * CM1 · El trabajo práctico de «Me preparo solo» se retoma donde quedó (docs/tandas/tanda-cm-2026-12-20.md). Sin IA.
 *
 * `page.route` ataja la ruta del trabajo práctico de la materia: `generar` devuelve 3 consignas de un fixture con una firma de prueba y
 * `corregir` devuelve correcciones de un fixture. Se arma el trabajo, se escribe en 2 consignas y se recarga (la pestaña que se
 * cierra): aparece la capa con «2 de 3 consignas con respuesta»; «Seguir donde estaba» muestra los dos textos y `generar` no se pide
 * nunca más. Al entregar sale la devolución y, al volver a entrar, ya no hay capa. Lo mismo con un invitado del Instituto Demo.
 * Datos «stg-cm1-», 390 × 844.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cm1-tp-retomado.spec.ts --workers=1
 */
const VIEWPORT = { width: 390, height: 844 }
const SUFIJO = Date.now().toString(36)
const ALUMNO_ID = `stg-cm1-alumno-${SUFIJO}`
const NOMBRE_INVITADO = `Rectora Prueba CM1 ${SUFIJO}`
const UNIDADES = [{ name: 'Unidad 1', topics: [{ name: 'Tema A' }, { name: 'Tema B' }] }]
const T = TRABAJO_PRACTICO.empezado
const TEXTO_1 = 'Mi respuesta a la primera consigna, escrita con bastante detalle.'
const TEXTO_2 = 'Mi respuesta a la segunda consigna, también con detalle suficiente.'

const CONSIGNAS = [1, 2, 3].map((n) => ({
  id: `cm1-c${n}`,
  tema: n === 3 ? 'Tema B' : 'Tema A',
  tipo: 'explicar',
  enunciado: `Consigna de prueba número ${n}: explicá el tema con tus palabras.`,
  guia: 'Guía de prueba',
  criterios: ['Define el concepto', 'Da un ejemplo'],
}))
const CORRECCIONES = CONSIGNAS.map((c) => ({ consignaId: c.id, tema: c.tema, nivel: 'logrado', bien: 'Bien explicado.', falto: 'Nada importante.', sugerencia: 'Probá con otro ejemplo.' }))

test.use({ viewport: VIEWPORT, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let contexto: BrowserContext

/** Ataja el trabajo práctico (sin IA) y cuenta cada acción que sale hacia la ruta. */
async function simularTP(p: Page) {
  const cuenta = { generar: 0, corregir: 0 }
  await p.route('**/api/autodidacta/*/trabajo-practico', async (ruta) => {
    const { accion } = JSON.parse(ruta.request().postData() ?? '{}') as { accion?: string }
    if (accion === 'generar') {
      cuenta.generar += 1
      return ruta.fulfill({ json: { consignas: CONSIGNAS, firma: 'firma-de-prueba-cm1', emitidoEn: Date.now() } })
    }
    cuenta.corregir += 1
    return ruta.fulfill({ json: { correcciones: CORRECCIONES, porTema: [] } })
  })
  // Nada más de IA: si algo la llama, que no llegue a ningún lado.
  await p.route('**/api/generate-quiz', (ruta) => ruta.abort())
  return cuenta
}

async function sinGravesNiCriticos(p: Page, donde: string) {
  const { violations } = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
  const graves = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.impact} · ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)
  expect(graves, `axe en ${donde}`).toEqual([])
}

/** Arma el trabajo desde «Practicá lo que quieras» (con cuenta: Unidad 1; en el portal: todo el programa). */
async function armarElTP(p: Page, portal: boolean) {
  const bloque = p.locator('[data-practicar-a-medida]')
  // Sin resultados el bloque viene plegado.
  const plegado = p.locator('[data-practicar-plegado]')
  if ((await plegado.count()) > 0 && (await plegado.getAttribute('open')) === null) await plegado.locator('summary').click()
  await bloque.scrollIntoViewIfNeeded()
  if (!portal) await bloque.getByRole('checkbox', { name: /^Unidad 1\b/ }).check()
  await bloque.getByRole('button', { name: AUTODIDACTA.practicar.trabajoPractico, exact: true }).click()
  await bloque.getByRole('button', { name: AUTODIDACTA.practicar.empezarTP }).click()
  await expect(p.getByRole('heading', { name: TRABAJO_PRACTICO.titulo, level: 2 })).toBeVisible({ timeout: 30_000 })
}

async function recorrido(p: Page, materiaId: number, portal: boolean) {
  const cuenta = await simularTP(p)
  await p.goto(`/autodidacta/${materiaId}`)
  await expect(contenido(p).locator(`[data-materia-autodidacta="${materiaId}"]`)).toBeVisible({ timeout: 60_000 })
  // Sin trabajo guardado, no hay capa.
  await expect(p.getByRole('dialog', { name: T.titulo })).toHaveCount(0)

  await armarElTP(p, portal)
  expect(cuenta.generar).toBe(1)
  // BW5: el trabajo va de a una consigna: el textbox visible es el de la consigna actual (las otras quedan ocultas).
  const campos = p.getByRole('textbox', { name: /^Consigna \d+ de \d+/ })
  await expect(p.getByRole('textbox', { name: /^Consigna \d+ de \d+/, includeHidden: true })).toHaveCount(3)
  await campos.fill(TEXTO_1)
  await p.getByRole('button', { name: TRABAJO_PRACTICO.siguiente }).click()
  await campos.fill(TEXTO_2)

  // La pestaña que se cierra: se recarga la página.
  await p.reload()
  const capa = p.getByRole('dialog', { name: T.titulo })
  await expect(capa).toBeVisible({ timeout: 60_000 })
  await expect(capa.getByText(T.progreso(2, 3))).toBeVisible()
  await expect(capa).toBeFocused()
  await sinGravesNiCriticos(p, 'la capa, en claro')
  await p.evaluate(() => localStorage.setItem('maestria-tema', 'oscuro'))
  await p.reload()
  await expect(capa).toBeVisible({ timeout: 60_000 })
  await sinGravesNiCriticos(p, 'la capa, en oscuro')
  await p.evaluate(() => localStorage.setItem('maestria-tema', 'claro'))

  await capa.getByRole('button', { name: T.seguir }).click()
  // Seguir abre en la primera consigna sin terminar (la 3); las tres están en el DOM.
  const retomados = p.getByRole('textbox', { name: /^Consigna \d+ de \d+/, includeHidden: true })
  await expect(retomados).toHaveCount(3)
  await expect(retomados.nth(0)).toHaveValue(TEXTO_1)
  await expect(retomados.nth(1)).toHaveValue(TEXTO_2)
  await expect(retomados.nth(2)).toHaveValue('')
  await retomados.nth(2).fill('Mi respuesta a la tercera consigna, con detalle suficiente también.')
  await p.getByRole('button', { name: TRABAJO_PRACTICO.entregar }).click()
  await expect(p.getByRole('heading', { name: TRABAJO_PRACTICO.devolucionTitulo })).toBeVisible({ timeout: 30_000 })
  // Una sola vez se pidió generar (al armarlo) y una sola vez corregir.
  expect(cuenta.generar).toBe(1)
  expect(cuenta.corregir).toBe(1)

  // Al volver a entrar, ya no hay capa (esperando algo positivo antes de mirar).
  await p.goto(`/autodidacta/${materiaId}`)
  await expect(contenido(p).locator(`[data-materia-autodidacta="${materiaId}"]`)).toBeVisible({ timeout: 60_000 })
  await p.waitForTimeout(1_000)
  await expect(p.getByRole('dialog', { name: T.titulo })).toHaveCount(0)
  expect(cuenta.generar).toBe(1)
}

test.afterAll(async () => {
  const sql = await sqlPromesa
  await contexto?.close().catch(() => {})
  const invitados = (await sql`SELECT id FROM users WHERE name = ${NOMBRE_INVITADO} AND is_guest = TRUE`.catch(() => [])) as { id: string }[]
  for (const { id } of invitados) {
    await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${id}`.catch(() => {})
    await sql`DELETE FROM autodidacta_usos WHERE user_id = ${id}`.catch(() => {})
    await sql`DELETE FROM teacher_programs WHERE user_id = ${id} AND personal = TRUE`.catch(() => {})
    await sql`DELETE FROM users WHERE id = ${id} AND is_guest = TRUE`.catch(() => {})
  }
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`DELETE FROM autodidacta_usos WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`DELETE FROM teacher_programs WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`DELETE FROM users WHERE id = ${ALUMNO_ID}`.catch(() => {})
})

test('una alumna con cuenta: arma el trabajo, escribe, recarga y sigue sin que se vuelva a generar', async ({ browser }) => {
  test.setTimeout(240_000)
  const sql = await sqlPromesa
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${ALUMNO_ID}, ${`${ALUMNO_ID}@staging.invalid`}, 'Alumna Prueba CM1', 'ALUMNO', true, NOW(), NOW())
  `
  contexto = await browser.newContext({ baseURL: BASE, viewport: VIEWPORT, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  await sinPrimeraVez(contexto)
  const page = await contexto.newPage()
  await entrarConId(page, ALUMNO_ID)
  const creada = await page.request.post('/api/autodidacta/materias', { data: { nombre: `E2E CM1 · ${SUFIJO}`, fechaExamen: new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10), unidades: UNIDADES, area: 'ciencias_naturales' } })
  expect(creada.ok(), await creada.text()).toBe(true)
  const materiaId = ((await creada.json()) as { id: number }).id
  await recorrido(page, materiaId, false)
})

test('un invitado del portal del Instituto Demo: lo mismo', async ({ browser }) => {
  test.setTimeout(240_000)
  const ctx = await browser.newContext({ baseURL: BASE, viewport: VIEWPORT, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  try {
    await sinPrimeraVez(ctx)
    const p = await ctx.newPage()
    await p.goto('/i/instituto-demo')
    await p.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
    await expect(p.getByRole('button', { name: /^Profesorado de/ }).first()).toBeVisible({ timeout: 30_000 })
    for (const carrera of await p.getByRole('button', { name: /^Profesorado de/ }).all()) {
      if ((await carrera.getAttribute('aria-expanded')) === 'false') await carrera.click()
    }
    await p.getByRole('button', { name: /^Didáctica de la Matemática/ }).click()
    const dialogo = p.getByRole('dialog')
    await dialogo.getByLabel('Tu nombre', { exact: true }).fill(NOMBRE_INVITADO)
    await dialogo.getByRole('button', { name: /^Entrar a / }).click()
    await p.waitForURL(/\/autodidacta\/\d+$/, { timeout: 60_000 })
    const materiaId = Number(p.url().match(/autodidacta\/(\d+)/)?.[1])
    await recorrido(p, materiaId, true)
  } finally {
    await ctx.close().catch(() => {})
  }
})
