import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BASE } from './base'

/**
 * CV1 · El foco de los botones es el contorno del sistema (2 px, separación de 2 px, color `--foco`), sin aro de box-shadow.
 * Con Tab, a 390 y 1280 px, en claro y en oscuro (el oscuro se elige con `maestria-tema`), en `/sign-in` (sin sesión) y en
 * `/teacher/banco` (docente). Sin IA: cualquier pedido a una ruta de IA se cuenta y tiene que dar 0.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cv1-foco-del-boton.spec.ts --workers=1
 */
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-cv1-docente-${SUFIJO}`
const sqlPromesa = sqlDeStaging()
const aIA: string[] = []

test.beforeAll(async () => {
  const sql = await sqlPromesa
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, ${'Docente CV1 Ficticia'}, 'DOCENTE', true, 'curso', NOW(), NOW())
  `
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await sql`DELETE FROM users WHERE id = ${DOCENTE_ID}`.catch((e: unknown) => console.warn('CV1: no se pudo borrar el usuario', e))
  expect(aIA, 'rutas de IA pedidas').toEqual([])
})

async function contexto(browser: import('@playwright/test').Browser, ancho: number, esquema: 'light' | 'dark'): Promise<BrowserContext> {
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: ancho > 600 ? 800 : 844 }, colorScheme: esquema, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  await sinPrimeraVez(ctx)
  if (esquema === 'dark') await ctx.addInitScript(() => { try { window.localStorage.setItem('maestria-tema', 'oscuro') } catch { /* sin storage */ } })
  return ctx
}

function vigilarIA(page: Page) {
  page.on('request', (r) => {
    if (/\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/.test(new URL(r.url()).pathname)) aIA.push(r.url())
  })
}

/** Tab hasta que el foco cae en un `[data-slot="button"]` (hasta 60 pasos). */
async function tabularHastaUnBoton(page: Page) {
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press('Tab')
    if (await page.evaluate(() => document.activeElement?.matches('[data-slot="button"]') ?? false)) return
  }
  throw new Error('Con Tab no se llegó a ningún botón del sistema en 60 pasos')
}

async function afirmarContorno(page: Page) {
  // Los botones tienen `transition-all`: el contorno se anima desde el valor por defecto (medium = 3px, sin separación)
  // hasta el del sistema. Se mide cuando terminó la transición.
  await expect
    .poll(() => page.evaluate(() => { const cs = getComputedStyle(document.activeElement as HTMLElement); return `${cs.outlineWidth} ${cs.outlineOffset}` }), { timeout: 3_000 })
    .toBe('2px 2px')
  const medida = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement
    const cs = getComputedStyle(el)
    const sonda = document.createElement('span')
    sonda.style.color = 'var(--foco)'
    document.body.appendChild(sonda)
    const foco = getComputedStyle(sonda).color
    sonda.remove()
    // getComputedStyle es un objeto vivo: los valores con foco se leen antes del blur().
    const conFoco = { estilo: cs.outlineStyle, ancho: cs.outlineWidth, separacion: cs.outlineOffset, color: cs.outlineColor, sombra: cs.boxShadow }
    const id = el.getAttribute('aria-label') || el.textContent?.trim().slice(0, 40) || el.outerHTML.slice(0, 80)
    // El mismo botón sin foco: si la sombra es otra, el foco está sumando un aro.
    el.blur()
    const sinFoco = getComputedStyle(el).boxShadow
    return { estilo: conFoco.estilo, ancho: conFoco.ancho, separacion: conFoco.separacion, color: conFoco.color, foco, conFoco: conFoco.sombra, sinFoco, id }
  })
  expect(medida.estilo, `outline-style de «${medida.id}»`).toBe('solid')
  expect(medida.ancho).toBe('2px')
  expect(medida.separacion).toBe('2px')
  expect(medida.color).toBe(medida.foco)
  expect(medida.conFoco, 'ningún aro de box-shadow sumado por el foco').toBe(medida.sinFoco)
}

for (const ancho of [390, 1280]) {
  for (const esquema of ['light', 'dark'] as const) {
    const nombre = `${ancho} px, ${esquema === 'light' ? 'claro' : 'oscuro'}`

    test(`/sign-in sin sesión: el botón enfocado dibuja el contorno de --foco (${nombre})`, async ({ browser }) => {
      const ctx = await contexto(browser, ancho, esquema)
      const page = await ctx.newPage()
      vigilarIA(page)
      await page.goto('/sign-in')
      await tabularHastaUnBoton(page)
      await afirmarContorno(page)
      await ctx.close()
    })

    test(`/teacher/banco con la docente: el botón enfocado dibuja el contorno de --foco (${nombre})`, async ({ browser }) => {
      const ctx = await contexto(browser, ancho, esquema)
      const page = await ctx.newPage()
      vigilarIA(page)
      await entrarConId(page, DOCENTE_ID)
      await page.goto('/teacher/banco')
      await page.waitForLoadState('networkidle')
      await tabularHastaUnBoton(page)
      await afirmarContorno(page)
      await ctx.close()
    })
  }
}
