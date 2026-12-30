import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { BASE } from './base'

/**
 * Tanda BU · BU1 — El píxel de Meta, de punta a punta y SIN tocar a Meta.
 *
 * Toda request a facebook.com o facebook.net se intercepta (`context.route`) y se contesta con un script vacío: nada sale
 * de la máquina. Lo que se mira es qué requests se INTENTARON y qué quedó en la cola de `fbq`.
 *
 *   - sin consentimiento: ninguna request a Meta, en ninguna página;
 *   - con consentimiento: `PageView` (y `ViewContent` en /precios) solo donde corresponde (decisión C16);
 *   - un invitado (cookie `maestria_guest`) o la marca del proxy: nada, ni en /profes, que es estática.
 *
 * Hace falta que el SERVIDOR tenga un `META_PIXEL_ID` ficticio (solo dígitos). Sin la variable E2E_META_PIXEL_ID, se salta:
 *
 *   META_PIXEL_ID=1234567890 npm run dev:staging -- --port 3100      (en una terminal)
 *   E2E_META_PIXEL_ID=1234567890 E2E_BASE=http://localhost:3100 npx playwright test e2e/bu1-pixel.spec.ts
 *
 * No necesita sesión, no escribe nada y no gasta IA. El portal `/i/instituto-demo` es el de staging (el de los e2e de BV).
 */
const ID = process.env.E2E_META_PIXEL_ID ?? ''
test.skip(!/^\d{5,20}$/.test(ID), 'Falta E2E_META_PIXEL_ID (el mismo META_PIXEL_ID ficticio con el que arrancó el servidor).')

const A_META = /^https?:\/\/([^/]+\.)?(facebook\.com|facebook\.net)(\/|$)/

async function bloquearMeta(context: BrowserContext): Promise<string[]> {
  const intentos: string[] = []
  await context.route(A_META, (route) => {
    intentos.push(route.request().url())
    return route.fulfill({ status: 200, contentType: 'application/javascript', body: '/* stub: nada llega a Meta */' })
  })
  return intentos
}

const consentir = (context: BrowserContext, valor: 'si' | 'no', base: string) =>
  context.addCookies([{ name: 'maestria_cookies', value: valor, url: base }])

/** Lo que el snippet dejó en la cola de `fbq` (el script de Meta es un stub y no la procesa). */
const eventos = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const q = (window as unknown as { fbq?: { queue?: unknown[][] } }).fbq?.queue ?? []
    return q.filter((a) => a[0] === 'track').map((a) => String(a[1]))
  })


/** Pantallas por las que pasa un alumno: sin sesión y sin marca, igual no montan el píxel. */
const DE_ALUMNO = ['/i/instituto-demo', '/preparar', '/aula/ABC234', '/autodidacta', '/sign-in?origen=meta&rol=alumno', '/sign-in?origen=profes&callbackUrl=%2Faula%2FABC234']

test.describe('BU1 · píxel de Meta', () => {
  for (const angulo of ['a1', 'a2', 'a3']) {
    test(`/profes/${angulo} dispara PageView al aceptar`, async ({ page, context }) => {
      await consentir(context, 'si', BASE)
      const intentos = await bloquearMeta(context)
      await page.goto(`/profes/${angulo}`)
      await expect.poll(() => eventos(page)).toContain('PageView')
      expect(intentos.length).toBeGreaterThan(0)
    })
  }

  test('las pantallas de alumno no lo cargan ni piden el consentimiento, aunque haya aceptado', async ({ page, context }) => {
    await consentir(context, 'si', BASE)
    const intentos = await bloquearMeta(context)
    for (const ruta of DE_ALUMNO) {
      const respuesta = await page.goto(ruta)
      expect(respuesta?.status(), ruta).toBeLessThan(500)
      await page.waitForLoadState('networkidle')
      // El portal tiene que ser el portal de verdad: sobre una 404 tampoco habría píxel y el caso no diría nada.
      if (ruta === '/i/instituto-demo') {
        expect(respuesta?.status(), ruta).toBe(200)
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
        await expect(page.locator('a[href^="/i/instituto-demo"]').first()).toBeAttached()
      }
      expect(intentos, ruta).toEqual([])
    }
  })

  // L60-1: el caso real es el ingreso por email, que termina en `router.replace(callbackUrl)` sin recargar. Acá se navega igual,
  // con el router de la app. El script de Meta es un stub, así que NO se puede afirmar que el fbevents real no mande un PageView
  // al cambiar la URL: se mira que quede pedido (`disablePushState`) y que la app no llame a `track` de nuevo.
  test('al pasar de /profes a una pantalla de alumno sin recargar, no sale ningún PageView nuevo', async ({ page, context }) => {
    await consentir(context, 'si', BASE)
    await bloquearMeta(context)
    await page.goto('/profes')
    await expect.poll(() => eventos(page)).toContain('PageView')
    const antes = await eventos(page)
    expect(await page.evaluate(() => (window as unknown as { fbq: { disablePushState?: boolean } }).fbq.disablePushState)).toBe(true)
    await page.evaluate(() => (window as unknown as { next: { router: { replace(url: string): void } } }).next.router.replace('/aula/ABC234'))
    await expect(page).toHaveURL(/\/aula\/ABC234/)
    await page.waitForLoadState('networkidle')
    // `eventos` lee la cola del mismo documento: si se hubiera recargado, `fbq` no existiría y la lista saldría vacía.
    expect(await eventos(page)).toEqual(antes)
  })

  test('sin consentimiento no sale ninguna request a Meta, en ninguna página', async ({ page, context }) => {
    const intentos = await bloquearMeta(context)
    for (const ruta of ['/profes', '/profes?origen=meta&ref=AD-prueba', '/sign-in?origen=profes', '/precios?para=profes']) {
      await page.goto(ruta)
      await page.waitForLoadState('networkidle')
    }
    // Con rechazo explícito, tampoco.
    await consentir(context, 'no', BASE)
    await page.goto('/profes')
    await page.waitForLoadState('networkidle')
    expect(intentos).toEqual([])
  })

  test('/profes pide el consentimiento y, al aceptar, dispara PageView', async ({ page, context }) => {
    const intentos = await bloquearMeta(context)
    await page.goto('/profes')
    await page.getByRole('button', { name: 'Aceptar' }).click()
    await expect.poll(() => eventos(page)).toContain('PageView')
    expect(intentos.some((u) => u.includes('connect.facebook.net/en_US/fbevents.js'))).toBe(true)
    expect(await eventos(page)).not.toContain('ViewContent')
  })

  test('/sign-in: PageView solo con origen=profes (o el origen del anuncio) en la URL', async ({ page, context }) => {
    await consentir(context, 'si', BASE)
    const intentos = await bloquearMeta(context)
    await page.goto('/sign-in')
    await page.waitForLoadState('networkidle')
    expect(intentos).toEqual([])

    await page.goto('/sign-in?origen=profes')
    await expect.poll(() => eventos(page)).toContain('PageView')
    expect(intentos.length).toBeGreaterThan(0)
  })

  test('el botón «Empezar» de /profes lleva origen=profes y /sign-in carga el píxel; la cookie de origen sola no alcanza', async ({ page, context }) => {
    await consentir(context, 'si', BASE)
    const intentos = await bloquearMeta(context)
    await page.goto('/profes?utm_source=instagram&utm_medium=paid&utm_content=a1-falta-feed45')
    await expect.poll(() => eventos(page)).toContain('PageView')
    await page.locator('[data-empezar-profes]').first().click()
    await expect(page).toHaveURL(/\/sign-in\?.*origen=profes/)
    await expect.poll(() => eventos(page)).toContain('PageView')
    // La cookie de origen ya quedó puesta; /sign-in sin el parámetro no carga nada.
    intentos.length = 0
    await page.goto('/sign-in?rol=docente')
    await page.waitForLoadState('networkidle')
    expect(intentos).toEqual([])
  })

  test('/precios: sin ?para=profes, nada (ni con el origen del anuncio); con ?para=profes, PageView y ViewContent', async ({ page, context }) => {
    await consentir(context, 'si', BASE)
    const intentos = await bloquearMeta(context)
    await page.goto('/precios')
    await page.waitForLoadState('networkidle')
    await page.goto('/precios?origen=meta&ref=AD-prueba')
    await page.waitForLoadState('networkidle')
    expect(intentos).toEqual([])

    await page.goto('/precios?para=profes')
    await expect.poll(() => eventos(page)).toEqual(expect.arrayContaining(['PageView', 'ViewContent']))
  })

  test('un invitado (cookie de invitado) no ve el píxel ni en /profes, aunque haya aceptado', async ({ page, context }) => {
    await consentir(context, 'si', BASE)
    await context.addCookies([{ name: 'maestria_guest', value: 'guest_ficticio.firma', url: BASE }])
    const intentos = await bloquearMeta(context)
    // La primera visita: el proxy deja la marca en la respuesta y el navegador ya la lee al hidratar.
    await page.goto('/profes?origen=meta&ref=AD-prueba')
    await page.waitForLoadState('networkidle')
    await page.goto('/precios?para=profes')
    await page.waitForLoadState('networkidle')
    await page.goto('/sign-in?origen=profes')
    await page.waitForLoadState('networkidle')
    expect(intentos).toEqual([])
    expect((await context.cookies()).some((c) => c.name === 'maestria_sin_pixel')).toBe(true)
    await page.goto('/profes')
    await expect(page.getByRole('button', { name: 'Aceptar' })).toHaveCount(0)
  })
})
