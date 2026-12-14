/**
 * Guardia de LS504: en el navegador, toda llamada a una ruta que usa IA y que el spec no simuló se corta con 503.
 * Las rutas de page.route del spec van antes que las del contexto: lo simulado sigue funcionando.
 */
import { test as base, expect } from 'playwright/test'
export * from 'playwright/test'
export { expect }

const IA = /\/api\/(generate-quiz|quiz\/(pista|grade-short-answer|revancha)|autodidacta\/[^/]+\/trabajo-practico|ayuda\/como-hago|curriculum\/parse-program|explain-error|teacher\/banco\/examen-viejo\/(aceptar|leer)|teacher\/correcciones\/[^/]+\/sugerir|teacher\/diagnosticos\/[^/]+\/cuestionarios|teacher\/ensayos\/rubrica|teacher\/grupos\/[^/]+\/reparto\/[^/]+\/generar|teacher\/programs\/(extract|guide|[^/]+\/separar-tema)|teacher\/quizzes\/[^/]+\/(corregir-tipos|regenerate-question))(\?|$|\/)/

export const bloqueadas: string[] = []

async function proteger(ctx: import('playwright/test').BrowserContext) {
  await ctx.route(IA, async (ruta) => {
    const req = ruta.request()
    console.log(`[GUARDIA-IA] bloqueada ${req.method()} ${req.url()}`)
    await ruta.fulfill({ status: 503, json: { error: 'bloqueada por la guardia de LS504' } })
  })
}

export const test = base.extend({
  browser: [async ({ browser }, use) => {
    const nuevo = browser.newContext.bind(browser)
    const nuevaPagina = browser.newPage.bind(browser)
    browser.newContext = (async (o?: object) => {
      const c = await nuevo(o)
      await proteger(c)
      return c
    }) as typeof browser.newContext
    browser.newPage = (async (o?: object) => {
      const p = await nuevaPagina(o)
      await proteger(p.context())
      return p
    }) as typeof browser.newPage
    await use(browser)
    browser.newContext = nuevo
    browser.newPage = nuevaPagina
  }, { scope: 'worker' }],
})
