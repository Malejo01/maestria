import { expect, test } from '@playwright/test'
import { contenido } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BASE } from './base'
import { datosDeRegistroDeLaCookie } from '../lib/hitos'
import { leerCookieDeOrigen } from '../lib/origen'
import { INGRESO } from '../lib/textos'

/**
 * L62 · El camino de los anuncios del 11/1: un celular de 390 adentro de Instagram o Facebook (Android y iPhone) toca el
 * anuncio a1, «Empezar gratis» y llega al ingreso, con el ángulo a1 guardado para el registro. No escribe en la base.
 *
 *   META_PIXEL_ID=1234567890 npm run dev:staging -- --port 3100
 *   E2E_META_PIXEL_ID=1234567890 E2E_BASE=http://localhost:3100 npx playwright test e2e/l62-anuncio-en-instagram.spec.ts --workers=1
 *
 * Los user agents son los de esas apps sobre Chromium: no es su navegador interno de verdad (en iPhone, WebKit). Nada sale a
 * Meta (todo pedido se intercepta) y no hay IA. Si el servidor no tiene el ingreso por email, se mira la línea sin email; el orden con email está en
 * app/(entrada)/sign-in/[[...sign-in]]/ingreso-cliente.l60d.test.tsx.
 */
test.skip(!/^\d{5,20}$/.test(process.env.E2E_META_PIXEL_ID ?? ''), 'Falta E2E_META_PIXEL_ID (el mismo META_PIXEL_ID ficticio del servidor).')

const A_META = /^https?:\/\/([^/]+\.)?(facebook\.com|facebook\.net)(\/|$)/
const ANUNCIO = '/profes/a1?utm_source=meta&utm_content=a1'
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A145M Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/128.0.6613.127 Mobile Safari/537.36'
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'

const CELULARES = [
  { app: 'instagram-android', ua: `${ANDROID} Instagram 350.0.0.0.0 Android` },
  { app: 'instagram-iphone', ua: `${IPHONE} Instagram 350.0.0.0.0 (iPhone14,5; iOS 18_0)` },
  { app: 'facebook-android', ua: `${ANDROID} [FB_IAB/FB4A;FBAV/480.0.0.0.0;]` },
  { app: 'facebook-iphone', ua: `${IPHONE} [FBAN/FBIOS;FBAV/480.0.0.0.0;]` },
]

for (const celular of CELULARES) {
  test(`${celular.app}: del anuncio a1 al ingreso`, async ({ browser }) => {
    test.setTimeout(300_000)
    const context = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, userAgent: celular.ua, isMobile: true, hasTouch: true, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
    try {
      const aMeta: string[] = []
      await context.route(A_META, (route) => {
        aMeta.push(route.request().url())
        return route.fulfill({ status: 200, contentType: 'application/javascript', body: '/* stub: nada llega a Meta */' })
      })
      await sinPrimeraVez(context)
      const page = await context.newPage()
      page.setDefaultTimeout(60_000)
      const pageViews = () =>
        page.evaluate(() => ((window as unknown as { fbq?: { queue?: unknown[][] } }).fbq?.queue ?? []).filter((a) => a[0] === 'track' && a[1] === 'PageView').length)
      const pideElPixel = () => aMeta.some((u) => u.includes('connect.facebook.net/en_US/fbevents.js'))

      // 1 · El anuncio: acepta las cookies y el píxel carga.
      await page.goto(ANUNCIO, { timeout: 120_000 })
      await contenido(page).getByRole('button', { name: 'Aceptar', exact: true }).click()
      await expect.poll(pideElPixel, { message: '/profes pide el píxel' }).toBe(true)
      await expect.poll(pageViews).toBeGreaterThan(0)

      // 2 · «Empezar gratis» → el ingreso, con el origen y el ángulo.
      const empezar = contenido(page).locator('[data-empezar-profes]').first()
      await expect(empezar).toHaveText(/^Empezar gratis/)
      await empezar.click()
      await page.waitForURL(/\/sign-in\?/, { timeout: 120_000 })
      expect(Object.fromEntries(new URL(page.url()).searchParams)).toMatchObject({ rol: 'docente', callbackUrl: '/teacher', utm_source: 'meta', utm_content: 'a1' })

      // Recargado, como si hubiera abierto el ingreso en frío: el píxel también carga acá.
      aMeta.length = 0
      await page.reload()
      await expect.poll(pideElPixel, { message: 'el ingreso pide el píxel' }).toBe(true)
      await expect.poll(pageViews).toBeGreaterThan(0)

      const google = contenido(page).getByRole('button', { name: INGRESO.conGoogle, exact: true })
      await expect(google).toBeVisible()
      const email = contenido(page).getByRole('button', { name: INGRESO.email.abrir, exact: true })
      const conEmail = (await email.count()) > 0
      const linea = contenido(page).getByText(conEmail ? INGRESO.googleNoAbre : INGRESO.googleNoAbreSinEmail, { exact: true })
      await expect(linea).toBeInViewport()
      const arriba = async (a: typeof linea, b: typeof linea) => expect((await a.boundingBox())!.y).toBeLessThan((await b.boundingBox())!.y)
      if (conEmail) {
        await arriba(linea, email)
        await arriba(email, google)
      } else {
        await arriba(linea, google)
      }
      test.info().annotations.push({ type: 'ingreso', description: conEmail ? 'con email' : 'sin email' })
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)

      // 3 · La cookie con la que se va a registrar, leída con el mismo código del servidor. El alta en sí pide Google o email,
      // que el server de prueba no tiene: de la cookie al hito «registro» lo cubre lib/registro-desde-el-anuncio.l62d.test.ts.
      const cookie = (await context.cookies()).find((c) => c.name === 'maestria_origen')?.value
      expect(datosDeRegistroDeLaCookie(leerCookieDeOrigen(cookie))).toMatchObject({ canal: 'meta', utmSource: 'meta', utmContent: 'a1' })
    } finally {
      await context.close()
    }
  })
}
