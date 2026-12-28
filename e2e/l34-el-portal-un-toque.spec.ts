import { expect, test, type Browser, type BrowserContext, type Page, type Route } from '@playwright/test'
import { contenido, preguntasSimuladas, responderUna, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { BASE } from './base'
import { llegarA, tarjeta } from './portal-ayudas'
import { AUTODIDACTA as T, CARGANDO, SESION_VENCIDA, TRABAJO_PRACTICO as TP } from '../lib/textos'

/**
 * L34 · El portal del instituto, empezar con un toque (C483 a C486, C489 y C490), como invitada, a 390 y 1280 px. SIN IA (USD 0):
 * `/api/generate-quiz` y el trabajo práctico se contestan o se cortan en el navegador; nada llega a un modelo.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l34-el-portal-un-toque.spec.ts --workers=1
 *
 * No se prueba acá que el reintento del TP cuente un solo uso: el uso lo registra el servidor después de generar con IA, y con la
 * respuesta simulada en el navegador el servidor no se entera (lo cubre el test de la ruta).
 *
 * Datos: invitadas «eqa-l34e2e-…» en el instituto-demo, que se borran en el `afterAll`.
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)

const PREFIJO = 'eqa-l34e2e-'
const SUFIJO = Date.now().toString(36)
const MATERIA = 'Didáctica de la Matemática'
const ANCHOS = [
  { ancho: 390, alto: 844 },
  { ancho: 1280, alto: 800 },
] as const
const TOPE = 'Usaste las 4 prácticas de este mes. Se renuevan el 1 de enero (texto ficticio de la prueba).'
const CONSIGNAS = [1, 2].map((n) => ({
  id: `c${n}`,
  tema: 'Tema de prueba',
  tipo: 'explicar',
  enunciado: `Consigna ficticia ${n}: explicá el tema con tus palabras.`,
  guia: 'Guía ficticia.',
  criterios: ['Nombra el concepto', 'Da un ejemplo'],
}))

let sql: Awaited<ReturnType<typeof sqlDeStaging>>
const contextos: BrowserContext[] = []

test.beforeAll(async () => {
  sql = await sqlDeStaging()
})

test.afterAll(async () => {
  for (const c of contextos) await c.close().catch(() => {})
  if (!sql) return
  const filas = (await sql`SELECT id FROM users WHERE name LIKE ${`${PREFIJO}%-${SUFIJO}`} AND is_guest = TRUE`) as { id: string }[]
  const ids = filas.map((f) => f.id)
  if (ids.length === 0) return
  // Contado ANTES de borrar (`ai_usage_log` se va en cascada).
  const [uso] = (await sql`SELECT COUNT(*)::int AS n FROM ai_usage_log WHERE user_id = ANY(${ids}::text[])`) as { n: number }[]
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ANY(${ids}::text[])`
  await sql`DELETE FROM autodidacta_usos WHERE user_id = ANY(${ids}::text[])`
  await sql`DELETE FROM teacher_programs WHERE user_id = ANY(${ids}::text[])`
  await sql`DELETE FROM users WHERE id = ANY(${ids}::text[]) AND is_guest = TRUE`
  console.log(`[l34] invitadas borradas: ${ids.length}; filas suyas en ai_usage_log: ${uso.n}`)
  expect(uso.n, 'IA en 0 para las invitadas del spec').toBe(0)
})

/** Una invitada nueva, parada en su materia del portal (primer día: sin ningún resultado). */
async function invitada(browser: Browser, caso: string, tam: (typeof ANCHOS)[number]) {
  const contexto = await browser.newContext({ baseURL: BASE, viewport: { width: tam.ancho, height: tam.alto }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', reducedMotion: 'reduce' })
  contextos.push(contexto)
  await sinPrimeraVez(contexto)
  // La guarda: ninguna ruta con un modelo detrás llega al servidor.
  for (const patron of ['**/api/generate-quiz', '**/api/curriculum/**', '**/api/autodidacta/*/trabajo-practico', '**/api/quiz/grade-short-answer', '**/api/quiz/hint']) {
    await contexto.route(patron, (ruta) => ruta.abort())
  }
  const page = await contexto.newPage()
  await page.goto('/i/instituto-demo')
  await esperarHidratacion(page)
  await llegarA(page, MATERIA)
  await tarjeta(page, MATERIA).click()
  const dialogo = page.getByRole('dialog')
  const nombre = `${PREFIJO}${caso}-${tam.ancho}-${SUFIJO}`
  await dialogo.getByLabel('Tu nombre', { exact: true }).fill(nombre)
  await dialogo.getByRole('button', { name: `Entrar a ${MATERIA}`, exact: true }).click()
  await page.waitForURL(/\/autodidacta\/\d+$/, { timeout: 60_000 })
  const materia = Number(page.url().match(/autodidacta\/(\d+)/)?.[1])
  await abrir(page, materia)
  const [fila] = (await sql`SELECT user_id FROM teacher_programs WHERE id = ${materia}`) as { user_id: string }[]
  return { page, contexto, materia, id: fila.user_id }
}

async function abrir(page: Page, id: number) {
  await page.goto(`/autodidacta/${id}`)
  await expect(contenido(page).locator(`[data-materia-autodidacta="${id}"]`)).toBeVisible({ timeout: 60_000 })
  await esperarHidratacion(page)
}

const formulario = (page: Page) => contenido(page).locator('[data-practicar-a-medida]')
const arriba = (page: Page) => contenido(page).locator('[data-empezar-ya]')
const caja = (page: Page) => contenido(page).locator('[data-tope-del-basico]')
const pases = (page: Page) => contenido(page).locator('[data-pases-del-instituto]')
const generar = (page: Page) => formulario(page).getByRole('button', { name: T.practicar.generarN(5), exact: true })
const empezarYa = (page: Page) => contenido(page).getByRole('button', { name: T.practicar.empezarYa(5), exact: true })

/** Los botones principales a la vista (superficie de acción), sin contar los de la tarjeta del pase del instituto. */
async function principales(page: Page): Promise<{ propios: string[]; enLosPases: string[] }> {
  return contenido(page).evaluate((raiz) => {
    const propios: string[] = []
    const enLosPases: string[] = []
    for (const el of raiz.querySelectorAll<HTMLElement>('button, a')) {
      if (!el.classList.contains('bg-accion') || !el.checkVisibility({ checkVisibilityCSS: true })) continue
      ;(el.closest('[data-pases-del-instituto]') ? enLosPases : propios).push((el.textContent ?? '').trim())
    }
    return { propios, enLosPases }
  })
}

/** El «Generar» de abajo del formulario. */
const abajo = (page: Page) => formulario(page).locator('button[type="submit"]')
const elegirElTP = (page: Page) => formulario(page).getByRole('button', { name: T.practicar.trabajoPractico, exact: true }).click()
const tp = (page: Page) => contenido(page).locator('[data-trabajo-practico]')
const botonProbar = (page: Page) => tp(page).getByRole('button', { name: TP.probarDeNuevo, exact: true })
const volver = (page: Page) => contenido(page).getByRole('button', { name: TP.volverALaMateria }).or(contenido(page).getByRole('link', { name: TP.volverALaMateria }))

/** Las consignas simuladas; devuelve las acciones que se pidieron. */
async function simularElTP(page: Page) {
  const acciones: string[] = []
  await page.route('**/api/autodidacta/*/trabajo-practico', async (ruta) => {
    acciones.push((ruta.request().postDataJSON() as { accion: string }).accion)
    await ruta.fulfill({ json: { consignas: CONSIGNAS, firma: 'firma-ficticia-l34', emitidoEn: Date.now() } })
  })
  return acciones
}

async function llegoElTrabajo(page: Page) {
  const titulo = tp(page).getByRole('heading', { name: TP.titulo, level: 1 })
  await expect(titulo).toBeVisible({ timeout: 30_000 })
  await expect(titulo).toBeFocused()
  await expect(tp(page).getByText(CONSIGNAS[0].enunciado)).toBeVisible()
}

const usos = async (materia: number) => ((await sql`SELECT COUNT(*)::int AS n FROM autodidacta_usos WHERE program_id = ${materia}`) as { n: number }[])[0].n

async function sinDesborde(page: Page) {
  const { ancho, visible } = await page.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
  expect(ancho, 'desborde horizontal').toBeLessThanOrEqual(visible)
}

/** La IA simulada del cuestionario, con los temas del pedido (así el resultado se guarda) y la primera opción siempre mal. */
async function contestar(ruta: Route) {
  const pedido = ruta.request().postDataJSON() as { questionCount?: number; topics: { id: string; name: string }[] }
  const preguntas = preguntasSimuladas(Number(pedido.questionCount) || 5).map((q, i) => {
    const tema = pedido.topics[i % pedido.topics.length]
    return { ...q, topic: tema.id, topicName: tema.name, correctAnswer: 1 }
  })
  await ruta.fulfill({ json: { questions: preguntas } })
}

for (const tam of ANCHOS) {
  test.describe(`a ${tam.ancho}`, () => {
    test('C484 y C483 · el primer día se empieza con un toque; después de practicar no se habla de prácticas gratis', async ({ browser }) => {
      test.setTimeout(240_000)
      const a = await invitada(browser, 'c484', tam)
      const { page } = a

      // En la primera pantalla, sin mover nada y sin que nada lo tape.
      expect(await page.evaluate(() => window.scrollY)).toBe(0)
      await expect(empezarYa(page)).toBeInViewport({ ratio: 1 })
      expect(
        await empezarYa(page).evaluate((el) => {
          const r = el.getBoundingClientRect()
          return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
        }),
        '«Empezar» está tapado',
      ).toBe(true)
      const { propios, enLosPases } = await principales(page)
      expect(propios).toEqual([T.practicar.empezarYa(5)])
      console.log(`[l34] ${tam.ancho}: ofertas del instituto: ${await pases(page).count()}; principales dentro de la tarjeta del pase: ${JSON.stringify(enLosPases)}`)
      await expect(generar(page)).toBeVisible()
      await expect(generar(page)).not.toHaveClass(/(^|\s)bg-accion(\s|$)/)
      await sinDesborde(page)

      // Sin red: el error sale junto al botón de arriba y el foco vuelve a él.
      await empezarYa(page).click()
      await expect(arriba(page).locator('[data-error-de-generacion]')).toBeVisible()
      await expect(contenido(page).locator('[data-error-de-generacion]')).toHaveCount(1)
      await expect(empezarYa(page)).toBeFocused()

      // La espera, junto al botón apretado.
      let soltar = () => {}
      const hasta = new Promise<void>((ok) => (soltar = ok))
      let pedidos = 0
      await page.route('**/api/generate-quiz', async (ruta) => {
        pedidos += 1
        await hasta
        await contestar(ruta)
      })
      await empezarYa(page).click()
      const espera = new RegExp(`${CARGANDO.armandoPreguntas}|${T.esperaLarga}`)
      await expect(arriba(page).getByRole('status').filter({ hasText: espera })).toBeVisible()
      await expect(contenido(page).getByRole('status').filter({ hasText: espera })).toHaveCount(1)
      await expect(arriba(page).getByRole('status').filter({ hasText: espera })).toBeInViewport()
      await expect(empezarYa(page)).toBeDisabled()
      soltar()
      await page.getByRole('radio').first().waitFor({ state: 'visible', timeout: 30_000 })
      expect(pedidos).toBe(1)

      for (let i = 0; i < 5; i++) await responderUna(page)
      await expect(page.getByRole('radio')).toHaveCount(0, { timeout: 20_000 })
      await expect(page.getByText(T.cuentaComoGratis)).toHaveCount(0)
      await expect
        .poll(async () => ((await sql`SELECT COUNT(*)::int AS n FROM autodidacta_resultados WHERE program_id = ${a.materia}`) as { n: number }[])[0].n)
        .toBe(1)
      // Volver a abrir la materia en la misma pestaña (la foto de antes de practicar queda guardada).
      await abrir(page, a.materia)

      // El control: el bloque de «qué cambió» está y ofrece volver a practicar, que es donde salía la frase.
      const cambio = contenido(page).locator('[data-que-cambio]')
      await expect(cambio).not.toBeEmpty()
      await expect(contenido(page).getByRole('button', { name: /^Practicar (este tema|estos temas)$/ })).toBeVisible()
      await expect(contenido(page).getByText(T.cuentaComoGratis)).toHaveCount(0)
      // Con datos ya no hay botón de arriba.
      await expect(arriba(page)).toHaveCount(0)
    })

    test('C490 y C485 · con «Trabajo práctico» el botón de arriba se queda; sin red antes de tocar se puede reintentar', async ({ browser }) => {
      test.setTimeout(180_000)
      const a = await invitada(browser, 'c485', tam)
      const { page } = a

      // Posición en el documento (el clic en «Trabajo práctico» desplaza la pantalla).
      const y = () => arriba(page).evaluate((el) => el.getBoundingClientRect().top + window.scrollY)
      const antes = await y()
      await elegirElTP(page)
      // C490: dos botones con el mismo nombre; el principal es el de arriba y el formulario no salta.
      const nombre = { name: T.practicar.empezarTP, exact: true }
      await expect(formulario(page).getByRole('button', nombre)).toHaveCount(2)
      await expect(arriba(page).getByRole('button', nombre)).toBeVisible()
      await expect(abajo(page)).toHaveText(T.practicar.empezarTP)
      await expect(abajo(page)).not.toHaveClass(/(^|\s)bg-accion(\s|$)/)
      expect((await principales(page)).propios).toEqual([T.practicar.empezarTP])
      expect(Math.abs((await y()) - antes), 'el botón de arriba no se movió').toBeLessThanOrEqual(1)

      await a.contexto.setOffline(true)
      await arriba(page).getByRole('button', nombre).click()

      const probar = botonProbar(page)
      await expect(probar).toBeVisible({ timeout: 30_000 })
      await expect(volver(page)).toHaveCount(1)
      await expect(volver(page)).toBeEnabled()
      await expect(tp(page).getByRole('alert')).toHaveText(T.sinRed)
      await expect(tp(page).getByRole('alert')).toBeFocused()
      expect((await principales(page)).propios).toEqual([TP.probarDeNuevo])
      expect(await usos(a.materia), 'la falla no cuenta una práctica').toBe(0)
      await sinDesborde(page)

      await a.contexto.setOffline(false)
      const acciones = await simularElTP(page)
      await probar.click()
      await llegoElTrabajo(page)
      await expect(probar).toHaveCount(0)
      await expect(volver(page)).toHaveCount(1)
      expect(acciones).toEqual(['generar'])
    })

    test('C489 · con un error del servidor hay «Probar de nuevo»; con la red cortada en vuelo, 402 o sesión vencida, no', async ({ browser }) => {
      test.setTimeout(240_000)
      const a = await invitada(browser, 'c489', tam)
      const { page } = a
      const ruta = '**/api/autodidacta/*/trabajo-practico'
      let pedidos = 0
      let contestarCon: (r: Route) => Promise<void> = (r) => r.abort()
      await page.route(ruta, async (r) => {
        pedidos += 1
        await contestarCon(r)
      })
      const json = (status: number, cuerpo: object) => (r: Route) => r.fulfill({ status, json: cuerpo })
      /** Abre la materia de nuevo y arma el TP desde «Generar» (el de abajo). */
      async function armar(como: (r: Route) => Promise<void>) {
        contestarCon = como
        pedidos = 0
        await abrir(page, a.materia)
        await elegirElTP(page)
        await abajo(page).click()
        await expect(tp(page).getByRole('heading', { name: TP.errorTitulo })).toBeVisible({ timeout: 30_000 })
      }
      async function sinReintento(caso: string, texto: string | null) {
        await expect(botonProbar(page), caso).toHaveCount(0)
        await expect(volver(page), caso).toHaveCount(1)
        await expect(volver(page), caso).toBeEnabled()
        if (texto === null) await expect(tp(page).getByRole('alert'), caso).toHaveCount(0)
        else await expect(tp(page).getByRole('alert'), caso).toHaveText(texto)
        expect((await principales(page)).propios, caso).toEqual([])
        expect(pedidos, caso).toBe(1)
      }

      await armar((r) => r.abort('internetdisconnected'))
      expect(await page.evaluate(() => navigator.onLine), 'el dispositivo cree tener red').toBe(true)
      await sinReintento('cortada en vuelo', T.sinRed)

      const PASE = 'Para el trabajo práctico hace falta el pase (texto ficticio de la prueba).'
      await armar(json(402, { error: PASE, codigo: 'pase', pase: true, motivo: 'tope_basico', renuevaEl: '2027-01-01' }))
      await sinReintento('402', PASE)

      await armar(json(401, { error: TP.necesitasEntrar }))
      await sinReintento('401', TP.necesitasEntrar)

      // Sesión vencida: lo dice el aviso global y acá no va un segundo alerta.
      await armar(json(401, { error: 'sesion_vencida', codigo: 'sesion_vencida' }))
      await sinReintento('sesión vencida', null)
      await expect(page.getByText(SESION_VENCIDA.titulo).first()).toBeVisible()

      for (const status of [500, 409, 429]) {
        const texto = `Falla ficticia ${status} de la prueba.`
        await armar(json(status, { error: texto }))
        await expect(tp(page).getByRole('alert'), `${status}`).toHaveText(texto)
        await expect(botonProbar(page), `${status}`).toBeVisible()
        await expect(volver(page), `${status}`).toHaveCount(1)
        expect((await principales(page)).propios).toEqual([TP.probarDeNuevo])
      }

      // Y el reintento arma el trabajo.
      contestarCon = (r) => r.fulfill({ json: { consignas: CONSIGNAS, firma: 'firma-ficticia-l34', emitidoEn: Date.now() } })
      pedidos = 0
      await botonProbar(page).click()
      await llegoElTrabajo(page)
      expect(pedidos).toBe(1)
      expect(await usos(a.materia)).toBe(0)
    })

    test('C486 · con el tope del básico la caja dice el motivo y recibe el foco', async ({ browser }) => {
      test.setTimeout(180_000)
      const a = await invitada(browser, 'c486', tam)
      const { page } = a
      const tope = (ruta: Route) => ruta.fulfill({ status: 402, json: { error: TOPE, pase: true, motivo: 'tope_basico', renuevaEl: '2027-01-01' } })

      // Desde el botón de arriba y, en otra carga, desde «Generar».
      for (const desde of ['arriba', 'generar'] as const) {
        if (desde === 'generar') await abrir(page, a.materia)
        await page.route('**/api/generate-quiz', tope)
        await (desde === 'arriba' ? empezarYa(page) : generar(page)).click()

        await expect(caja(page), desde).toBeVisible()
        await expect(caja(page).getByText(TOPE, { exact: true })).toBeVisible()
        await expect(caja(page)).toBeFocused()
        await expect(caja(page)).toHaveAccessibleDescription(TOPE)
        await expect(caja(page)).toBeInViewport()
        // El motivo, una sola vez: ni junto al botón apretado ni en otro aviso.
        await expect(contenido(page).getByText(TOPE)).toHaveCount(1)
        await expect(contenido(page).locator('[data-error-de-generacion]')).toHaveCount(0)
        // El principal es el de la caja.
        const { propios, enLosPases } = await principales(page)
        expect(propios, desde).toHaveLength(1)
        expect(await caja(page).locator('button.bg-accion').count(), desde).toBe(1)
        expect(enLosPases).toEqual([])
        await sinDesborde(page)
      }
    })
  })
}
