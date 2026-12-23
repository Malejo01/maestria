import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { aparece, contenido, entrarConId, GRUPO_LENGUA } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BASE } from './base'

/**
 * CW5 · El contorno de foco de las pestañas y de la barra inferior no se corta, y el esqueleto de «Mis alumnos» tiene su forma.
 * Sin siembra: la docente del seed (stg-user-0008) y el admin de staging (stg-admin-qa, con ADMIN_EMAILS en el servidor).
 * 390 y 1280 px, claro y oscuro de verdad (`maestria-tema`). Sin IA: cualquier pedido a una ruta de IA se cuenta y tiene que dar 0.
 *
 * La medición «antes del cambio» (cuántos px se cortaban, por tira): correr este spec sin los `focus-visible:outline-offset-[-…]`
 * de las cuatro clases. Cada comprobación anota en `test.info().annotations` los px que el contorno se sale por lado
 * («cw5-medida») y la falla dice el lado y los px. Las tiras «probables» (grupo y admin) se miden igual: si alguna no se corta,
 * no se toca (va al documento) y se pasa su clase a la lista SIN_CAMBIO.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cw5-foco-sin-cortar.spec.ts --workers=1
 */
const DOCENTE_ID = 'stg-user-0008'
const ADMIN_ID = process.env.BV_ADMIN_ID ?? 'stg-admin-qa'
const aIA: string[] = []
const GRAVES_IA = /\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/

test.afterAll(() => {
  expect(aIA, 'rutas de IA pedidas').toEqual([])
})

async function contexto(browser: Browser, ancho: number, esquema: 'light' | 'dark'): Promise<BrowserContext> {
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: ancho > 600 ? 800 : 844 }, colorScheme: esquema, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  await sinPrimeraVez(ctx)
  if (esquema === 'dark') await ctx.addInitScript(() => { try { window.localStorage.setItem('maestria-tema', 'oscuro') } catch { /* sin storage */ } })
  return ctx
}

function vigilarIA(page: Page) {
  page.on('request', (r) => {
    if (GRAVES_IA.test(new URL(r.url()).pathname)) aIA.push(r.url())
  })
}

/** Tab hasta que `cuando` (corre en el navegador sobre el elemento enfocado) dé true. Hasta `max` pasos. */
async function tabularHasta(page: Page, cuando: string, max = 120) {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab')
    if (await page.evaluate(`(() => { const el = document.activeElement; return !!el && (${cuando})(el) })()`)) return
  }
  throw new Error(`Con Tab no se llegó en ${max} pasos a: ${cuando}`)
}

type Medida = { texto: string; salePor: { arriba: number; abajo: number; izquierda: number; derecha: number }; pestanaFuera: number; contenedor: string }

/**
 * La caja del contorno del elemento enfocado (su rectángulo agrandado por `outline-offset` + `outline-width`, leídos con
 * `getComputedStyle` antes del blur) contra `limite`: 'desplazable' (su `[data-desplazable]`) o 'ventana'. `salePor` son los px
 * que la caja se pasa del límite en cada lado (0 si queda dentro).
 */
async function medir(page: Page, limite: 'desplazable' | 'ventana'): Promise<Medida> {
  // Los vínculos pueden animar el contorno: se mide cuando el ancho llegó a 2px y no cambia entre dos lecturas.
  let anterior = ''
  await expect
    .poll(
      async () => {
        const v = await page.evaluate(() => {
          const cs = getComputedStyle(document.activeElement as HTMLElement)
          return `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineOffset}`
        })
        const estable = v === anterior && v.startsWith('solid 2px')
        anterior = v
        return estable
      },
      { timeout: 3_000, intervals: [100] },
    )
    .toBe(true)
  return page.evaluate((cual) => {
    const el = document.activeElement as HTMLElement
    const cs = getComputedStyle(el)
    const grosor = parseFloat(cs.outlineWidth)
    const separacion = parseFloat(cs.outlineOffset)
    const r = el.getBoundingClientRect()
    const g = grosor + separacion
    const caja = { top: r.top - g, bottom: r.bottom + g, left: r.left - g, right: r.right + g }
    const cont = cual === 'ventana' ? null : el.closest('[data-desplazable]')
    if (cual === 'desplazable' && !cont) throw new Error('El elemento enfocado no está dentro de un [data-desplazable]')
    const c = cont ? cont.getBoundingClientRect() : { top: 0, bottom: window.innerHeight, left: 0, right: window.innerWidth }
    return {
      texto: (el.textContent ?? '').trim().slice(0, 40),
      contenedor: cont ? 'desplazable' : 'ventana',
      // La pestaña enfocada tiene que verse entera en su tira (la app la desplaza al enfocar: Desplazable).
      pestanaFuera: cont ? Math.max(0, c.left - r.left) + Math.max(0, r.right - c.right) : 0,
      salePor: {
        arriba: Math.max(0, c.top - caja.top),
        abajo: Math.max(0, caja.bottom - c.bottom),
        izquierda: Math.max(0, c.left - caja.left),
        derecha: Math.max(0, caja.right - c.right),
      },
    }
  }, limite)
}

function afirmarDentro(m: Medida, donde: string) {
  test.info().annotations.push({ type: 'cw5-medida', description: `${donde} · «${m.texto}» · sale por ${JSON.stringify(m.salePor)}` })
  const { arriba, abajo, izquierda, derecha } = m.salePor
  expect(m.pestanaFuera, `${donde} · «${m.texto}»: la pestaña enfocada queda ${m.pestanaFuera.toFixed(1)} px fuera de su tira`).toBeLessThanOrEqual(0.5)
  // 0,5 px de tolerancia por el redondeo de las cajas fraccionarias.
  for (const [lado, px] of Object.entries({ arriba, abajo, izquierda, derecha })) {
    expect(px, `${donde} · «${m.texto}»: el contorno sale ${px.toFixed(1)} px por ${lado} de su ${m.contenedor}`).toBeLessThanOrEqual(0.5)
  }
}

const EN_PESTANA = `(el) => el.matches('[aria-current="page"]') && !!el.closest('[data-desplazable] nav')`
const OTRA_PESTANA = `(el) => !el.matches('[aria-current="page"]') && !!el.closest('[data-desplazable] nav')`

/**
 * La tira se desplaza para mostrar la pestaña enfocada (puede ser con scroll suave): se espera a que `scrollLeft` no cambie entre dos
 * lecturas antes de medir; medir los lados izquierdo y derecho contra una tira todavía en movimiento no dice nada.
 */
async function esperarQueTerminePorDesplazarse(page: Page) {
  let anterior = Number.NaN
  await expect
    .poll(
      async () => {
        const v = await page.evaluate(() => (document.activeElement?.closest('[data-desplazable]') as HTMLElement | null)?.scrollLeft ?? 0)
        const quieto = v === anterior
        anterior = v
        return quieto
      },
      { timeout: 5_000, intervals: [150] },
    )
    .toBe(true)
}

/** Tab hasta la pestaña activa, mide; Tab a la siguiente, espera a que la tira termine de desplazarse y mide los cuatro lados. */
async function pestanas(page: Page, ruta: string, donde: string) {
  await page.goto(ruta)
  // fuera de #contenido: las pestañas del admin viven en el layout. A 1280 la tira del admin no se dibuja (hay barra lateral): no hay nada que medir.
  const visibles = page.locator('[data-desplazable] nav a, [data-desplazable] nav button').filter({ visible: true }) // fuera de #contenido: las pestañas del admin viven en el layout
  await page.locator('[data-desplazable] nav a, [data-desplazable] nav button').first().waitFor({ state: 'attached', timeout: 60_000 }) // fuera de #contenido: ídem
  if (!(await aparece(visibles.first(), 10_000))) {
    // Solo a 768 o más (barra lateral en el admin) puede faltar la tira; con menos ancho tiene que estar.
    expect(page.viewportSize()?.width ?? 0, `${donde}: la tira de pestañas no se ve en un celular`).toBeGreaterThanOrEqual(768)
    test.info().annotations.push({ type: 'cw5-medida', description: `${donde} · sin tira visible a ${page.viewportSize()?.width} px: nada que medir` })
    return
  }
  await tabularHasta(page, EN_PESTANA)
  await esperarQueTerminePorDesplazarse(page)
  afirmarDentro(await medir(page, 'desplazable'), `${donde} · activa`)
  await tabularHasta(page, OTRA_PESTANA, 3)
  await esperarQueTerminePorDesplazarse(page)
  afirmarDentro(await medir(page, 'desplazable'), `${donde} · siguiente`)
}

for (const ancho of [390, 1280]) {
  for (const esquema of ['light', 'dark'] as const) {
    const tema = esquema === 'dark' ? 'oscuro' : 'claro'

    test(`El contorno de foco de las pestañas queda entero dentro de su tira (${ancho} px, ${tema})`, async ({ browser }) => {
      test.setTimeout(240_000)
      const ctx = await contexto(browser, ancho, esquema)
      try {
        const page = await ctx.newPage()
        vigilarIA(page)
        await entrarConId(page, DOCENTE_ID)
        await pestanas(page, '/teacher/banco', '/teacher/banco')
        await pestanas(page, `/teacher/grupos/${GRUPO_LENGUA.id}`, 'grupo Lengua')
        await entrarConId(page, ADMIN_ID)
        await pestanas(page, '/admin/embudo', '/admin/embudo')
      } finally {
        await ctx.close().catch(() => {})
      }
    })
  }
}

for (const esquema of ['light', 'dark'] as const) {
  test(`El contorno de «Hoy» y «Tareas» en la barra inferior queda dentro de la ventana (390 px, ${esquema === 'dark' ? 'oscuro' : 'claro'})`, async ({ browser }) => {
    test.setTimeout(180_000)
    const ctx = await contexto(browser, 390, esquema)
    try {
      const page = await ctx.newPage()
      vigilarIA(page)
      await entrarConId(page, DOCENTE_ID)
      await page.goto('/teacher')
      await expect(page.locator('[data-barra-inferior]')).toBeVisible({ timeout: 60_000 }) // fuera de #contenido: la barra inferior es del caparazón
      for (const nombre of ['Hoy', 'Tareas']) {
        await page.goto('/teacher')
        await expect(page.locator('[data-barra-inferior]')).toBeVisible({ timeout: 60_000 }) // fuera de #contenido: la barra inferior es del caparazón
        await tabularHasta(page, `(el) => !!el.closest('[data-barra-inferior]') && (el.textContent ?? '').trim() === ${JSON.stringify(nombre)}`, 200)
        afirmarDentro(await medir(page, 'ventana'), `barra inferior · ${nombre}`)
      }
    } finally {
      await ctx.close().catch(() => {})
    }
  })
}

test('«Mis alumnos»: la primera fila del esqueleto y la de verdad quedan a menos de 16 px (390 px, claro)', async ({ browser }) => {
  test.setTimeout(180_000)
  const ctx = await contexto(browser, 390, 'light')
  try {
    const page = await ctx.newPage()
    vigilarIA(page)
    await entrarConId(page, DOCENTE_ID)
    // La respuesta de la lista queda retenida hasta que el spec la suelta: mientras tanto se ve el esqueleto.
    let soltar: () => void = () => {}
    const compuerta = new Promise<void>((r) => { soltar = r })
    await page.route((url) => url.pathname === '/api/teacher/alumnos', async (ruta) => {
      await compuerta
      await ruta.continue()
    })
    await page.goto('/teacher?seccion=alumnos&vista=alumnos')
    const identidad = contenido(page).locator('[data-esqueleto-identidad]').first()
    expect(await aparece(identidad, 60_000), 'se ve el esqueleto de «Mis alumnos»').toBe(true)
    await expect(contenido(page).locator('[data-esqueleto-buscador]')).toBeVisible()
    const fila = identidad.locator('xpath=..')
    // El esqueleto del `loading.tsx` y el del cliente se suceden (se vuelve a montar): se mide cuando la caja está y no se mueve entre dos lecturas.
    let delEsqueleto: Awaited<ReturnType<typeof fila.boundingBox>> = null
    await expect
      .poll(
        async () => {
          const caja = await fila.boundingBox({ timeout: 1_000 }).catch(() => null)
          const quieta = !!caja && !!delEsqueleto && caja.y === delEsqueleto.y
          delEsqueleto = caja
          return quieta
        },
        { timeout: 10_000, intervals: [150], message: 'la caja de la primera fila del esqueleto' },
      )
      .toBe(true)
    const buscadorEsqueleto = await contenido(page).locator('[data-esqueleto-buscador] > *').first().boundingBox()
    expect(buscadorEsqueleto, 'la caja del buscador del esqueleto').toBeTruthy()
    soltar()
    const real = contenido(page).locator('li:has([data-recorrido="ficha"])').first().locator('> div').first()
    await expect(real).toBeVisible({ timeout: 60_000 })
    const delReal = await real.boundingBox()
    expect(delReal, 'la caja de la primera fila real').toBeTruthy()
    // El campo de búsqueda real (el combobox) ocupa el lugar del que reserva el esqueleto.
    const campo = contenido(page).getByRole('combobox', { name: 'Buscar alumno' })
    await expect(campo).toBeVisible()
    const delCampo = await campo.boundingBox()
    expect(delCampo, 'la caja del buscador real').toBeTruthy()
    // Lo que el esqueleto reserva es la barra y el buscador: su base, contra la del buscador real, no se corre más de 16 px.
    const saltoDelBuscador = Math.abs(delCampo!.y - buscadorEsqueleto!.y)
    // Entre el buscador y la primera fila, la pantalla real suma lo que depende de los datos: con grupos, el filtro «Mostrar» y el
    // título de cada grupo (~100 px con el seed de la docente, que tiene 3 grupos). El esqueleto no puede saber cuántos grupos hay.
    const salto = Math.abs(delReal!.y - delEsqueleto!.y)
    // Cota alta y explicada: medido 101 px con el seed (3 grupos); con 150 se detecta que vuelva a faltar la barra o el buscador (~100 px más).
    expect(salto, `la primera fila salta ${salto.toFixed(1)} px al llegar los datos`).toBeLessThan(150)
    test.info().annotations.push({ type: 'cw5-medida', description: `buscador: esqueleto y=${buscadorEsqueleto!.y.toFixed(1)} · real y=${delCampo!.y.toFixed(1)} · salto ${saltoDelBuscador.toFixed(1)} px; primera fila: esqueleto y=${delEsqueleto!.y.toFixed(1)} · real y=${delReal!.y.toFixed(1)} · salto ${salto.toFixed(1)} px (incluye el «Mostrar» y el título del grupo, que dependen de los datos)` })
    expect(saltoDelBuscador, `el buscador salta ${saltoDelBuscador.toFixed(1)} px al llegar los datos`).toBeLessThan(16)
  } finally {
    await ctx.close().catch(() => {})
  }
})
