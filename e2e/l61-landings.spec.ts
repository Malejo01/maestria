import { expect, test } from '@playwright/test'
import { BASE } from './base'
import { contenido } from './ayudas'
import { CURSOS_LANDING, INSTITUTOS_LANDING } from '../lib/textos'

/**
 * L61 · /cursos e /institutos sin sesión, a 390 y a 1280: responden 200, tienen un solo llamado, su título de pestaña, no desbordan a lo ancho y no piden nada a Meta aunque antes se haya
 * aceptado el consentimiento en /profes. No escribe nada ni usa IA.
 *
 * El llamado de /cursos es el alta de docente, con su `origen` y las UTM de la URL. El de /institutos, con
 * `MAESTRIA_WHATSAPP_CONTACTO` en el servidor es WhatsApp; sin ella, el mail de contacto (ux68).
 * El pedido a Meta solo puede fallar si el servidor tiene `META_PIXEL_ID` (ficticio): con E2E_META_PIXEL_ID se exige además
 * que /profes sí lo pida, para que «ninguno» en las otras diga algo.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l61-landings.spec.ts --workers=1
 */
const A_META = /^https?:\/\/([^/]+\.)?(facebook\.com|facebook\.net)(\/|$)/
const CON_PIXEL = /^\d{5,20}$/.test(process.env.E2E_META_PIXEL_ID ?? '')
const UTM = { utm_source: 'instagram', utm_medium: 'paid', utm_campaign: 'eqa-l61', utm_content: 'c1' }

const PAGINAS = [
  { ruta: '/cursos', origen: 'cursos', titulo: CURSOS_LANDING.titulo, boton: CURSOS_LANDING.empezar },
  { ruta: '/institutos', origen: 'institutos', titulo: INSTITUTOS_LANDING.titulo, boton: INSTITUTOS_LANDING.escribinosPorEmail },
]

for (const ancho of [390, 1280]) {
  for (const p of PAGINAS) {
    test(`${p.ruta} a ${ancho}`, async ({ page, context }) => {
      const aMeta: string[] = []
      await context.route(A_META, (route) => {
        aMeta.push(route.request().url())
        return route.fulfill({ status: 200, contentType: 'application/javascript', body: '/* stub: nada llega a Meta */' })
      })
      await page.setViewportSize({ width: ancho, height: 844 })

      // Se acepta el consentimiento donde se puede: en /profes. Sin píxel en el servidor no hay aviso y la cookie va a mano.
      await context.addCookies(CON_PIXEL ? [] : [{ name: 'maestria_cookies', value: 'si', url: BASE }])
      await page.goto(`${BASE}/profes`)
      if (CON_PIXEL) {
        await page.getByRole('button', { name: 'Aceptar' }).click()
        await expect.poll(() => aMeta.length, { message: '/profes sí pide el píxel' }).toBeGreaterThan(0)
      }
      await page.waitForLoadState('networkidle')
      aMeta.length = 0

      const respuesta = await page.goto(`${BASE}${p.ruta}?${new URLSearchParams(UTM)}`)
      expect(respuesta?.status()).toBe(200)
      await expect(page).toHaveTitle(`${p.titulo} · MaestrIA`)
      await expect(page.getByRole('heading', { level: 1, name: p.titulo })).toBeVisible()

      const llamados = contenido(page).locator('a, button')
      await expect(llamados).toHaveCount(1)
      await expect(llamados).toBeVisible()
      const href = (await llamados.getAttribute('href')) ?? ''
      if (p.ruta === '/institutos' && href.startsWith('https://wa.me/')) {
        await expect(llamados).toContainText(INSTITUTOS_LANDING.escribinos)
      } else if (p.ruta === '/institutos') {
        await expect(llamados).toHaveText(p.boton)
        expect(href).toMatch(/^mailto:/)
      } else {
        await expect(llamados).toHaveText(p.boton)
        // Las UTM se suman en el navegador, después de hidratar.
        await expect
          .poll(async () => {
            const u = new URL((await llamados.getAttribute('href'))!, BASE)
            return { ruta: u.pathname, ...Object.fromEntries(u.searchParams) }
          })
          .toEqual({ ruta: '/sign-in', rol: 'docente', callbackUrl: '/teacher', origen: p.origen, ...UTM })
      }

      await page.waitForLoadState('networkidle')
      const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(desborde, 'desborde a lo ancho').toBeLessThanOrEqual(0)
      expect(aMeta, 'pedidos a Meta').toEqual([])
    })
  }
}

/**
 * ux65-c · Un celular dentro de Instagram (390×700): el aviso de cookies no tapa el «Empezar gratis» de /profes. Solo hay aviso
 * con `META_PIXEL_ID` en el servidor.
 */
test.describe('/profes a 390×700 con el aviso de cookies', () => {
  test.skip(!CON_PIXEL, 'Sin E2E_META_PIXEL_ID no hay aviso que mirar.')

  for (const ruta of ['/profes', '/profes/a1', '/profes/a2', '/profes/a3']) {
    test(`${ruta}: el botón queda arriba del aviso`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 700 })
      await page.goto(`${BASE}${ruta}`)
      const aviso = contenido(page).locator('[data-aviso-de-cookies]')
      await expect(aviso).toBeVisible()
      const boton = contenido(page).locator('[data-empezar-profes]').first()
      const [b, a] = await Promise.all([boton.boundingBox(), aviso.boundingBox()])
      expect(b!.y + b!.height, 'borde de abajo del botón contra borde de arriba del aviso').toBeLessThanOrEqual(a!.y)
    })
  }
})
