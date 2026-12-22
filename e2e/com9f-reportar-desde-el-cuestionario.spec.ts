import { expect, test, type Locator, type Page } from '@playwright/test'
import { alumnaNueva, borrarAlumnaNueva, marca, responderUna, simularGeneracion } from './ayudas'
import { BASE, esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { AUTODIDACTA, CUESTIONARIO_A_PANTALLA, CUESTIONARIO_ACCESIBLE, REPORTAR } from '../lib/textos'

/**
 * COM9f · «Reportar un problema» dentro de la capa modal del cuestionario.
 * Con el cuestionario abierto (`role="dialog"` + `aria-modal`) el botón flotante queda fuera del diálogo; el control nuevo
 * (`components/reportar-desde-el-cuestionario.tsx`) vive adentro, abre el mismo panel por EVENTO_ABRIR_REPORTE y el foco
 * vuelve a él al cerrar con Escape.
 *
 * IA simulada (generación y lectura del programa con page.route): no gasta. Alumna nueva por ancho, borrada al final.
 * Usa el diagnóstico de «Me preparo solo» (el mismo camino que bw4-diagnostico-corrige) para abrir la capa sin IA real.
 * Sin correr en la rama: lo corre el lead contra :3000.
 *   E2E_BASE=http://localhost:3000 npx playwright test e2e/com9f-reportar-desde-el-cuestionario.spec.ts
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)

const UNIDADES = [
  { name: 'Unidad 1: La perspectiva antropológica', topics: [{ name: 'El concepto de cultura' }, { name: 'Etnocentrismo y relativismo' }] },
  { name: 'Unidad 2: Parentesco y rituales', topics: [{ name: 'Familia y parentesco' }, { name: 'Ritos de paso' }] },
]

const ANCHOS = [390, 1280] as const

/** Dos cajas se pisan si se cruzan en los dos ejes (con 1 px de tolerancia por el redondeo). */
async function sePisan(a: Locator, b: Locator): Promise<boolean> {
  const [ca, cb] = [await a.boundingBox(), await b.boundingBox()]
  expect(ca, 'la primera caja se dibuja').not.toBeNull()
  expect(cb, 'la segunda caja se dibuja').not.toBeNull()
  const x = Math.min(ca!.x + ca!.width, cb!.x + cb!.width) - Math.max(ca!.x, cb!.x)
  const y = Math.min(ca!.y + ca!.height, cb!.y + cb!.height) - Math.max(ca!.y, cb!.y)
  return x > 1 && y > 1
}

for (const ancho of ANCHOS) {
  test.describe(`COM9f (${ancho} px)`, () => {
    test.describe.configure({ mode: 'serial' })

    let page: Page
    let alumna = ''

    test.beforeAll(async ({ browser }) => {
      test.setTimeout(180_000)
      const ctx = await browser.newContext({
        baseURL: BASE,
        viewport: { width: ancho, height: 844 },
        locale: 'es-AR',
        timezoneId: 'America/Argentina/Buenos_Aires',
      })
      page = await ctx.newPage()
      alumna = await alumnaNueva(page, `c9f${ancho}`)
      await simularGeneracion(page, { diagnostico: { userId: alumna } })
      await page.route('**/api/curriculum/parse-program', (ruta) =>
        ruta.fulfill({ json: { units: UNIDADES, area: 'sociales', areaConfianza: 0.9, extractionMethod: 'ai' } }),
      )
      await page.goto('/practicar')
      await page.getByRole('link', { name: new RegExp(AUTODIDACTA.entradaPracticar.titulo) }).click()
      await page.locator('input[type="file"]').setInputFiles({ name: 'programa.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 programa de prueba') })
      await expect(page.getByText('Leímos 2 unidades y 4 temas.')).toBeVisible()
      const nombre = `E2E · COM9f ${marca()}`
      await page.getByLabel('Nombre de la materia', { exact: true }).fill(nombre)
      await page.getByLabel('Fecha del examen', { exact: true }).fill(new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10))
      await page.getByRole('button', { name: 'Crear mi materia' }).click()
      await expect(page.getByRole('heading', { name: nombre })).toBeVisible({ timeout: 30_000 })
      await esperarHidratacion(page)
      await page.getByRole('button', { name: 'Hacer el diagnóstico' }).click()
      await expect(page.getByRole('progressbar', { name: CUESTIONARIO_ACCESIBLE.avance })).toBeVisible({ timeout: 60_000 })
    })

    test.afterAll(async () => {
      await borrarAlumnaNueva(alumna)
      await page?.context().close()
    })

    const capa = () => page.getByRole('dialog', { name: CUESTIONARIO_A_PANTALLA.etiqueta })
    // Inerte puede quedar fuera del árbol de accesibilidad: se la busca incluyendo lo oculto.
    const capaConInert = () => page.getByRole('dialog', { name: CUESTIONARIO_A_PANTALLA.etiqueta, includeHidden: true })
    const botonDeAdentro = () => capa().getByRole('button', { name: REPORTAR.abrir })
    const panel = () => page.getByRole('dialog').filter({ has: page.getByRole('button', { name: REPORTAR.cerrar }) })

    test('el botón del reporte está dentro de la capa del cuestionario y mide al menos 44 x 44', async () => {
      await expect(capa()).toBeVisible()
      await expect(botonDeAdentro()).toBeVisible()
      await expect(botonDeAdentro()).toHaveCount(1)
      const caja = await botonDeAdentro().boundingBox()
      expect(caja!.width).toBeGreaterThanOrEqual(44)
      expect(caja!.height).toBeGreaterThanOrEqual(44)
    })

    test('al activarlo se ve el panel del reporte', async () => {
      await botonDeAdentro().click()
      await expect(panel()).toBeVisible()
    })

    test('Escape cierra el panel y el foco vuelve al botón de adentro', async () => {
      await expect(panel()).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(panel()).toHaveCount(0)
      await expect(botonDeAdentro()).toBeFocused()
      // La capa sigue abierta: Escape cerró solo el reporte.
      await expect(capa()).toBeVisible()
    })

    test('COM9g: con la capa y el panel abiertos, el panel es modal y la capa queda inerte; al cerrar se va el inert', async () => {
      await botonDeAdentro().click()
      await expect(panel()).toBeVisible()
      await expect(panel()).toHaveAttribute('aria-modal', 'true')
      await expect(capaConInert()).toHaveAttribute('inert', '')
      await page.keyboard.press('Escape')
      await expect(panel()).toHaveCount(0)
      await expect(capaConInert()).not.toHaveAttribute('inert', '')
      await expect(botonDeAdentro()).toBeFocused()
    })

    test('en el encabezado, el botón no pisa el contador ni la barra de progreso', async () => {
      const barra = capa().getByRole('progressbar', { name: CUESTIONARIO_ACCESIBLE.avance })
      const contador = capa().getByText(/^\d+\/\d+$/).first()
      await expect(contador).toBeVisible()
      expect(await sePisan(botonDeAdentro(), contador), 'el botón pisa el contador').toBe(false)
      expect(await sePisan(botonDeAdentro(), barra), 'el botón pisa la barra de progreso').toBe(false)
      // Y el encabezado no se desborda a los costados.
      const caja = await botonDeAdentro().boundingBox()
      expect(caja!.x + caja!.width).toBeLessThanOrEqual(ancho + 1)
    })

    test('en los resultados, el botón fijo no pisa la insignia del encabezado', async () => {
      test.setTimeout(240_000)
      const barra = capa().getByRole('progressbar', { name: CUESTIONARIO_ACCESIBLE.avance })
      for (let i = 0; i < 40 && (await barra.isVisible().catch(() => false)); i++) await responderUna(page)
      await expect(barra).toHaveCount(0)
      const encabezado = capa().locator('header').first()
      await expect(encabezado).toBeVisible({ timeout: 30_000 })
      await expect(botonDeAdentro()).toBeVisible()
      const insignia = encabezado.locator('span').first()
      await expect(insignia).toBeVisible()
      expect(await sePisan(botonDeAdentro(), insignia), 'el botón pisa la insignia').toBe(false)
      expect(await sePisan(botonDeAdentro(), encabezado.getByRole('heading', { level: 1 })), 'el botón pisa el título').toBe(false)
      const caja = await botonDeAdentro().boundingBox()
      expect(caja!.width).toBeGreaterThanOrEqual(44)
      expect(caja!.height).toBeGreaterThanOrEqual(44)
      // En los resultados también abre el panel y devuelve el foco.
      await botonDeAdentro().click()
      await expect(panel()).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(panel()).toHaveCount(0)
      await expect(botonDeAdentro()).toBeFocused()
    })

    test('fuera del cuestionario, el botón flotante abre y cierra como siempre', async () => {
      await page.getByRole('link', { name: AUTODIDACTA.verMiPlan }).click()
      await expect(page.getByRole('heading', { name: 'Tu plan hasta el examen' })).toBeVisible({ timeout: 30_000 })
      await expect(page.getByRole('dialog', { name: CUESTIONARIO_A_PANTALLA.etiqueta })).toHaveCount(0)
      await esperarHidratacion(page)
      // El flotante cambia de nombre (píldora, etiqueta o ícono): se lo busca por su marca.
      const flotante = page.locator('[data-recorrido="reportar"]') // fuera de #contenido: el flotante cuelga de app-guards, no de la pantalla
      await expect(flotante).toBeVisible()
      await expect(flotante).toHaveAttribute('aria-expanded', 'false')
      await flotante.click()
      await expect(flotante).toHaveAttribute('aria-expanded', 'true')
      await expect(panel()).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(panel()).toHaveCount(0)
      await expect(flotante).toHaveAttribute('aria-expanded', 'false')
      await expect(flotante).toBeFocused()
      // Y con el botón: abre y vuelve a cerrar.
      await flotante.click()
      await expect(panel()).toBeVisible()
      await page.getByRole('button', { name: REPORTAR.cerrar }).first().click()
      await expect(panel()).toHaveCount(0)
    })
  })
}
