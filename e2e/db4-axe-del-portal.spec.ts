import AxeBuilder from '@axe-core/playwright'
import { mkdirSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page, type TestInfo } from '@playwright/test'
import { alumnaNueva, borrarAlumnaNueva, capturaCompleta, contenido, marca, responderUna, simularGeneracion, sqlDeStaging } from './ayudas'
import { esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { carpetaDeCapturas } from './capturas'
import { botonDeCarrera, CARRERAS_DEMO } from './portal-ayudas'
import { AUTODIDACTA, TRABAJO_PRACTICO as T } from '../lib/textos'

/**
 * DB4 · axe en las pantallas de BW (las primeras que ve la alumna del piloto), en claro y oscuro, a 390 y a 1280.
 * Pantallas: la portada en sus tres pasos, `/i/<slug>/pedir` con el error de validación a la vista, la materia del portal con
 * «Elegí qué practicar» abierto (invitada con nombres largos) y el TP por consignas (IA simulada, como bw5).
 * Falla con `serious`/`critical`; `moderate`/`minor` se anotan y se logean. reducedMotion: 'reduce' y 300 ms tras cambiar el tema.
 * A 390 también exige que no haya desborde horizontal (con el nombre largo de la invitada y de la materia).
 * IA: USD 0. Toda ruta de IA se ataja con `page.route`: se afirma que ninguna llegó sin simular y que `ai_usage_log` queda igual.
 * Datos: invitada «Rectora Prueba DB4 …» y alumnas `stg-cp5-db4-…`, se borran en `afterAll`.
 *
 *   E2E_BASE=http://localhost:3000 npx playwright test e2e/db4-axe-del-portal.spec.ts --workers=1 --retries=0   (con `npm run dev:staging`)
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.describe.configure({ mode: 'serial' })

const SLUG = 'instituto-demo'
const DIR = carpetaDeCapturas('db4')
mkdirSync(DIR, { recursive: true })
const SUFIJO = Date.now().toString(36)
const NOMBRE_LARGO = `Rectora Prueba DB4 con un nombre bastante largo ${SUFIJO}`
const MATERIA_LARGA = 'Didáctica de la Matemática con un nombre extraordinariamente largo para probar el desborde horizontal'
const ANCHOS = [390, 1280]
const TEMAS = ['claro', 'oscuro'] as const
const ETIQUETAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']

/** Las rutas con un modelo detrás: lo que llegue sin simular se anota y se aborta. */
const sinSimular: string[] = []
const RUTAS_DE_IA = /\/api\/(generate-quiz|quiz\/grade|curriculum\/|autodidacta\/[^/]+\/(trabajo-practico)|i\/[^/]+\/pedir-materia)/
async function atajarIA(p: Page | BrowserContext) {
  await p.route(RUTAS_DE_IA, (r) => {
    sinSimular.push(`${r.request().method()} ${new URL(r.request().url()).pathname}`)
    return r.abort('blockedbyclient')
  })
}

async function modo(page: Page, m: (typeof TEMAS)[number]) {
  await page.evaluate((x) => {
    try { localStorage.setItem('maestria-tema', x) } catch {}
    document.documentElement.setAttribute('data-theme', x)
  }, m)
  await page.waitForTimeout(300)
}

async function sinDesborde(p: Page, etiqueta: string) {
  const { ancho, visible } = await p.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
  expect.soft(ancho, `${etiqueta}: scrollWidth ${ancho} > clientWidth ${visible} (desborde horizontal)`).toBeLessThanOrEqual(visible)
}

/** Mide la pantalla actual en claro y oscuro; a 390 también el desborde. */
async function medir(page: Page, pantalla: string, info: TestInfo, opciones: { desborde?: boolean; conH1?: boolean } = {}) {
  const ancho = page.viewportSize()?.width ?? 0
  for (const tema of TEMAS) {
    await modo(page, tema)
    const etiqueta = `${pantalla} · ${tema} · ${ancho}`
    await capturaCompleta(page, `${DIR}/${pantalla.replace(/\W+/g, '-')}-${tema}-${ancho}.png`).catch(() => {})
    const { violations } = await new AxeBuilder({ page }).withTags(ETIQUETAS).exclude('nextjs-portal').analyze()
    const resumen = (v: (typeof violations)[number]) =>
      `${v.id} (${v.impact}) x${v.nodes.length}: ${v.nodes.slice(0, 3).map((n) => `${n.target.join(' ')} :: ${(n.any[0]?.message ?? n.failureSummary ?? '').slice(0, 110).replace(/\s+/g, ' ')}`).join(' | ')}`
    // DD1: en el cuestionario y en el TP, la falta de h1 también falla (los demás moderate se siguen anotando).
    const graves = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical' || (opciones.conH1 && v.id === 'page-has-heading-one'))
    for (const v of violations) {
      console.log(`[axe ${v.impact}] ${etiqueta}: ${resumen(v)}`)
      if (!graves.includes(v)) info.annotations.push({ type: `axe-${v.impact}`, description: `${etiqueta}: ${resumen(v)}` })
    }
    info.annotations.push({ type: 'axe', description: `${etiqueta}: ${violations.length} violaciones, ${graves.length} graves` })
    expect.soft(graves.map(resumen), `${etiqueta}: violaciones serious/critical`).toEqual([])
    if (opciones.desborde && ancho <= 400) await sinDesborde(page, etiqueta)
  }
}

let sql: Awaited<ReturnType<typeof sqlDeStaging>>
let iaAntes = -1
const alumnas: string[] = []

const filasDeIA = async () => Number(((await sql`SELECT COUNT(*)::int AS n FROM ai_usage_log`) as { n: number }[])[0].n)

test.beforeAll(async () => {
  sql = await sqlDeStaging()
  iaAntes = await filasDeIA()
})

test.afterAll(async () => {
  try {
    const filas = (await sql`SELECT id FROM users WHERE name = ${NOMBRE_LARGO} AND is_guest = TRUE`) as { id: string }[]
    for (const { id } of filas) {
      await sql`DELETE FROM teacher_programs WHERE user_id = ${id} AND personal = TRUE`.catch(() => {})
      await sql`DELETE FROM users WHERE id = ${id} AND is_guest = TRUE`.catch(() => {})
    }
    for (const id of alumnas) await borrarAlumnaNueva(id)
  } finally {
    if (sinSimular.length) console.log('[db4] rutas de IA sin simular que se intentaron:', sinSimular.join(', '))
  }
})

for (const ancho of ANCHOS) {
  test(`DB4 · portada en sus tres pasos a ${ancho}`, async ({ browser }, info) => {
    test.setTimeout(240_000)
    const ctx = await browser.newContext({ locale: 'es-AR', reducedMotion: 'reduce', viewport: { width: ancho, height: ancho > 1000 ? 800 : 844 } })
    const page = await ctx.newPage()
    await atajarIA(page)
    const res = await page.goto(`/i/${SLUG}`, { waitUntil: 'load' })
    expect(res?.status(), 'la portada no devolvió 200: falta MAESTRIA_PORTAL_INSTITUCION=1 o el seed del instituto').toBe(200)
    await esperarHidratacion(page)
    await expect(page.getByRole('heading', { level: 1, name: 'Instituto Demo' })).toBeVisible()
    await medir(page, 'portada-1-carrera', info, { desborde: true })

    await botonDeCarrera(page, CARRERAS_DEMO[0]).click()
    await expect(page.getByRole('button', { name: 'Volver a elegir la carrera' })).toBeVisible()
    await medir(page, 'portada-2-anio', info, { desborde: true })

    await page.getByRole('button', { name: /^(\d\.(er|º) año|Otras materias)$/ }).first().click()
    await expect(page.getByRole('button', { name: 'Volver a elegir el año' })).toBeVisible()
    await medir(page, 'portada-3-materias', info, { desborde: true })
    await ctx.close()
  })

  test(`DB4 · pedir materia con error de validación a ${ancho}`, async ({ browser }, info) => {
    test.setTimeout(240_000)
    const ctx = await browser.newContext({ locale: 'es-AR', reducedMotion: 'reduce', viewport: { width: ancho, height: ancho > 1000 ? 800 : 844 } })
    const page = await ctx.newPage()
    await atajarIA(page)
    await page.route('**/api/i/**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort('blockedbyclient')))
    await page.goto(`/i/${SLUG}/pedir?anio=2`, { waitUntil: 'load' })
    await esperarHidratacion(page)
    await expect(page.getByRole('heading', { level: 1, name: 'Pedí tu materia' })).toBeVisible()
    await page.getByRole('button', { name: 'Enviar el pedido' }).click()
    await expect(page.getByText('Escribí el nombre de la materia.')).toBeVisible()
    await expect(page.getByText('Elegí el programa en PDF o Word.')).toBeVisible()
    await medir(page, 'pedir-con-error', info, { desborde: true })
    await ctx.close()
  })

  test(`DB4 · materia del portal con «Elegí qué practicar» y nombres largos a ${ancho}`, async ({ browser }, info) => {
    test.setTimeout(240_000)
    const ctx = await browser.newContext({ locale: 'es-AR', reducedMotion: 'reduce', viewport: { width: ancho, height: ancho > 1000 ? 800 : 844 } })
    const page = await ctx.newPage()
    await atajarIA(page)
    await page.goto(`/i/${SLUG}`, { waitUntil: 'load' })
    await esperarHidratacion(page)
    await botonDeCarrera(page, CARRERAS_DEMO[0]).click()
    const anios = page.getByRole('button', { name: /^(\d\.(er|º) año|Otras materias)$/ })
    let abierta = false
    for (let i = 0; i < (await anios.count()) && !abierta; i++) {
      await anios.nth(i).click()
      const t = page.getByRole('button', { name: /^Didáctica de la Matemática/ })
      if ((await t.count()) > 0) {
        await t.first().click()
        abierta = true
      } else await page.getByRole('button', { name: 'Volver a elegir el año' }).click()
    }
    expect(abierta, 'no apareció «Didáctica de la Matemática» en ningún año').toBe(true)
    const dialogo = page.getByRole('dialog')
    await dialogo.getByLabel('Tu nombre', { exact: true }).fill(NOMBRE_LARGO)
    await dialogo.getByRole('button', { name: /^Entrar a / }).click()
    await page.waitForURL(/\/autodidacta\/\d+$/, { timeout: 60_000 })
    const materia = Number(page.url().match(/autodidacta\/(\d+)/)?.[1])

    // La materia sembrada de la invitada, con nombres largos en la materia y en cada unidad y tema.
    const [fila] = (await sql`SELECT units FROM teacher_programs WHERE id = ${materia}`) as { units: { name: string; topics?: { name: string }[] }[] }[]
    const unidades = (fila.units ?? []).map((u) => ({
      ...u,
      name: `${u.name} ${'con un título larguísimo '.repeat(2)}`.trim(),
      topics: (u.topics ?? []).map((t) => ({ ...t, name: `${t.name} y un tema de nombre larguísimo sinseparaciones${'x'.repeat(30)}` })),
    }))
    await sql`UPDATE teacher_programs SET subject_name = ${MATERIA_LARGA}, units = ${JSON.stringify(unidades)}::jsonb WHERE id = ${materia}`
    await page.reload({ waitUntil: 'load' })
    await esperarHidratacion(page)

    const practicar = page.getByRole('heading', { name: 'Elegí qué practicar' })
    await expect(practicar).toBeVisible()
    const plegado = contenido(page).locator('[data-practicar-plegado]')
    if ((await plegado.count()) > 0 && (await plegado.getAttribute('open')) === null) await plegado.locator('summary').click()
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Didáctica de la Matemática')
    await medir(page, 'materia-del-portal', info, { desborde: true })

    // La portada con «Hola, <nombre largo>» tampoco desborda.
    await page.getByRole('link', { name: /^Volver a / }).first().click()
    await page.waitForURL(new RegExp(`/i/${SLUG}`))
    await esperarHidratacion(page)
    await expect(page.getByText(/^Hola, /)).toBeVisible()
    if (ancho <= 400) await sinDesborde(page, `portada con invitada · ${ancho}`)
    await ctx.close()
  })

  test(`DB4 · el TP por consignas a ${ancho} (IA simulada)`, async ({ page }, info) => {
    test.setTimeout(240_000)
    await page.setViewportSize({ width: ancho, height: ancho > 1000 ? 800 : 844 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const UNIDADES = [{ name: 'Unidad 1: Los números', topics: [{ name: 'Fracciones' }, { name: 'Proporcionalidad' }] }]
    const CONSIGNAS = ['Fracciones', 'Proporcionalidad'].map((tema, i) => ({
      id: `c${i + 1}`, tema, tipo: 'explicar',
      enunciado: `Consigna ficticia ${i + 1}: explicá «${tema}» con tus palabras.`,
      guia: 'Guía ficticia.', criterios: ['Nombra el concepto', 'Da un ejemplo'],
    }))
    const alumna = await alumnaNueva(page, `db4-${ancho}`)
    alumnas.push(alumna)
    await atajarIA(page)
    // Estas rutas se registran después de la guarda: tienen prioridad y son las que simulan.
    await simularGeneracion(page)
    await page.route('**/api/curriculum/parse-program', (r) => r.fulfill({ json: { units: UNIDADES, area: 'matematica', areaConfianza: 0.9, extractionMethod: 'ai' } }))
    await page.route('**/api/autodidacta/*/trabajo-practico', (ruta) => {
      const pedido = ruta.request().postDataJSON() as { accion?: string }
      if (pedido.accion === 'generar') return ruta.fulfill({ json: { consignas: CONSIGNAS, firma: 'firma-ficticia-db4', emitidoEn: Date.now() } })
      return ruta.fulfill({ json: { correcciones: [], porTema: [] } })
    })

    await page.goto('/practicar')
    await page.getByRole('link', { name: new RegExp(AUTODIDACTA.entradaPracticar.titulo) }).click()
    await page.locator('input[type="file"]').setInputFiles({ name: 'programa.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 programa de prueba') })
    await page.getByLabel('Nombre de la materia', { exact: true }).fill(`E2E · DB4 ${ancho} ${marca()}`)
    await page.getByLabel('Fecha del examen', { exact: true }).fill(new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10))
    await page.getByRole('button', { name: 'Crear mi materia' }).click()
    await expect(page).toHaveURL(/autodidacta\/\d+/, { timeout: 30_000 })
    const materia = Number(page.url().match(/autodidacta\/(\d+)/)?.[1])
    await sql`UPDATE teacher_programs SET pase_hasta = CURRENT_DATE + 30 WHERE id = ${materia} AND user_id = ${alumna} AND personal = TRUE`
    await page.reload()
    await esperarHidratacion(page)

    await page.getByRole('button', { name: AUTODIDACTA.hacerDiagnostico }).click()
    // Se mide la primera pregunta, no la espera ni la pantalla de atrás: con sus opciones o su campo ya dibujados.
    await expect(page.getByRole('radio').or(page.locator('input[inputmode="decimal"], input[inputmode="text"], textarea')).first()).toBeVisible({ timeout: 60_000 })
    await medir(page, 'cuestionario-pregunta-1', info, { conH1: true })
    for (let i = 0; i < 5; i++) await responderUna(page)
    await page.getByRole('link', { name: AUTODIDACTA.verMiPlan }).click()
    await esperarHidratacion(page)
    const bloque = contenido(page).locator('[data-practicar-a-medida]')
    const plegado = contenido(page).locator('[data-practicar-plegado]')
    if ((await plegado.count()) > 0 && (await plegado.getAttribute('open')) === null) await plegado.locator('summary').click()
    await bloque.scrollIntoViewIfNeeded()
    await bloque.getByRole('button', { name: AUTODIDACTA.practicar.trabajoPractico, exact: true }).click()
    await bloque.getByRole('checkbox', { name: /^Unidad 1\b/ }).check()
    await bloque.getByRole('button', { name: AUTODIDACTA.practicar.empezarTP }).click()
    await expect(page.getByRole('heading', { name: T.titulo, level: 1 })).toBeVisible({ timeout: 30_000 })
    await medir(page, 'tp-consigna-1', info, { conH1: true })

    // Entregar incompleto: las marcas de «falta» a la vista.
    await page.getByRole('textbox').fill('tres palabras nomás')
    await page.getByRole('button', { name: T.entregar }).click()
    await expect(page.getByText(T.faltanConsignas([1, 2]))).toBeVisible()
    await medir(page, 'tp-entrega-incompleta', info, { conH1: true })
  })
}

test('DB4 · la IA quedó en cero', async () => {
  expect(sinSimular, 'una ruta de IA recibió un pedido sin simular').toEqual([])
  expect(await filasDeIA(), 'ai_usage_log cambió').toBe(iaAntes)
})
