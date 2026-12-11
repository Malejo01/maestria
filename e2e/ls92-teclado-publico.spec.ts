import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { sqlDeStaging } from './ayudas'
import { BASE, crearGrupoConTarea, HAY_STAGING, limpiar, MOTIVO_SIN_STAGING, type Grupo } from './az-ayudas'

/**
 * LS92 · Recorrido con teclado de lo público y del invitado (solo Tab, Shift+Tab, Enter, Esc y flechas, nada de mouse y sin
 * axe), a 390 y a 1280 px y sin IA. Es el mismo criterio que `ls70-teclado.spec.ts`, del lado de quien todavía no tiene cuenta:
 *
 *   1. La portada `/`: el salto al contenido (si existe), el menú, el campo del código del grupo y el CTA del docente.
 *   2. `/precios` y `/profes`: cada CTA se alcanza con Tab.
 *   3. `/aula/<codigo>` como invitado: escribir el nombre, unirse con Enter y llegar a la primera tarea.
 *   4. `/sign-in`: los enlaces legales y el botón de Google (se llega, no se aprieta).
 *
 * En cada pantalla se recorre la página entera con Tab y en cada parada se comprueba que (a) el foco no cayó en `<body>`,
 * (b) el elemento con foco se ve y (c) el foco se ve: un `outline` o un `box-shadow` calculado distinto de `none`.
 * Después se vuelve con Shift+Tab. Si algo no se puede hacer con teclado o el foco se pierde o no se ve, el caso lo dice en el
 * mensaje: es de la app y acá no se arregla.
 *
 *   npx playwright test e2e/ls92-teclado-publico.spec.ts --workers=1      (con `npm run dev:staging`)
 *
 * Datos propios: un docente con su grupo y su tarea (los de `az-ayudas.ts`); el invitado se crea por la pantalla. Todo se borra
 * en el `afterAll` (el invitado ocupa cupo en el grupo: `limpiar` lo borra con el docente).
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
// El servidor de desarrollo recién arrancado compila cada ruta en frío: 20 s (el valor por defecto) no alcanza para crear los datos.
test.use({ baseURL: BASE, trace: 'off', actionTimeout: 120_000, navigationTimeout: 120_000 })

const SUFIJO = `${Date.now().toString(36)}ls92`
const MAX_TABS = 120
const ANCHOS = [390, 1280] as const

let sql: Awaited<ReturnType<typeof sqlDeStaging>>
let grupo: Grupo | undefined
const ids: string[] = []
const contextos: BrowserContext[] = []

test.beforeAll(async ({ browser }) => {
  test.setTimeout(300_000)
  sql = await sqlDeStaging()
  grupo = await crearGrupoConTarea(browser, sql, SUFIJO)
  contextos.push(grupo.docente)
})

test.afterAll(async () => {
  await limpiar(sql, grupo?.docenteId ?? `stg-az-docente-${SUFIJO}`, ids, contextos)
})

interface Parada {
  tag: string
  nombre: string
  visible: boolean
  /** `outline` o `box-shadow` calculado distinto de none. */
  indicador: boolean
  href: string
}

const parada = (page: Page): Promise<Parada> =>
  page.evaluate(() => {
    const e = document.activeElement as HTMLElement | null
    if (!e) return { tag: '', nombre: '', visible: false, indicador: false, href: '' }
    const r = e.getBoundingClientRect()
    const estilo = getComputedStyle(e)
    const conOutline = estilo.outlineStyle !== 'none' && parseFloat(estilo.outlineWidth) > 0 && estilo.outlineColor !== 'rgba(0, 0, 0, 0)'
    const conSombra = estilo.boxShadow !== 'none'
    const nombre = (e.getAttribute('aria-label') ?? e.innerText ?? e.getAttribute('placeholder') ?? '').trim().replace(/\s+/g, ' ').slice(0, 80)
    return {
      tag: e.tagName,
      nombre,
      visible: r.width > 0 && r.height > 0 && estilo.visibility !== 'hidden' && estilo.display !== 'none',
      indicador: conOutline || conSombra,
      href: e.getAttribute('href') ?? '',
    }
  })

async function apretar(page: Page, tecla: string, donde: string): Promise<Parada> {
  await page.keyboard.press(tecla)
  const p = await parada(page)
  expect(p.tag, `el foco se perdió con ${tecla} (${donde})`).not.toBe('BODY')
  return p
}

interface Recorrido {
  paradas: Parada[]
  /** Paradas donde el foco no se ve (sin outline ni box-shadow). */
  sinIndicador: string[]
  /** Paradas que no se ven en pantalla. */
  ocultas: string[]
}

/** Tab hasta volver a la primera parada (o hasta MAX_TABS). */
async function recorrerConTab(page: Page, donde: string): Promise<Recorrido> {
  const paradas: Parada[] = []
  const sinIndicador: string[] = []
  const ocultas: string[] = []
  for (let i = 0; i < MAX_TABS; i++) {
    await page.keyboard.press('Tab')
    const p = await parada(page)
    // Al final de la página el foco sale de la app (al botón de herramientas de Next en desarrollo o al navegador): termina el recorrido.
    if (paradas.length > 0 && (p.tag === 'BODY' || p.tag === 'NEXTJS-PORTAL')) break
    expect(p.tag, `el foco se perdió con Tab antes de recorrer nada (${donde})`).not.toBe('BODY')
    const etiqueta = `${p.nombre || `<${p.tag.toLowerCase()}>`}${p.href ? ` [${p.href}]` : ''}`
    // Si dio la vuelta (llegó al navegador o a la primera parada otra vez), termina.
    if (paradas.length > 0 && p.tag === paradas[0].tag && p.nombre === paradas[0].nombre && p.href === paradas[0].href) break
    // Los controles nativos de un <video> (reproducir, silenciar, línea de tiempo) son paradas de Tab internas del navegador: `activeElement`
    // sigue siendo el <video> y el aro de foco lo dibuja el propio navegador, así que no se puede medir. Sólo se mide la primera parada del <video>.
    const controlNativo = p.tag === 'VIDEO' && paradas.at(-1)?.tag === 'VIDEO'
    paradas.push(p)
    if (!p.visible) ocultas.push(etiqueta)
    if (!p.indicador && !controlNativo) sinIndicador.push(etiqueta)
  }
  console.log(`[LS92] ${donde}: ${paradas.length} paradas · ${paradas.map((x) => x.nombre || `<${x.tag.toLowerCase()}>`).join(' > ')}`)
  return { paradas, sinIndicador, ocultas }
}

/** Comprueba el recorrido entero y que cada nombre esperado se haya alcanzado con Tab. */
async function recorridoLimpio(page: Page, donde: string, esperados: RegExp[]) {
  const r = await recorrerConTab(page, donde)
  expect(r.paradas.length, `${donde}: con Tab no se llegó a nada`).toBeGreaterThan(0)
  expect.soft(r.ocultas, `${donde}: el foco pasó por elementos que no se ven`).toEqual([])
  expect.soft(r.sinIndicador, `${donde}: el foco no se ve (ni outline ni box-shadow) en estos elementos`).toEqual([])
  for (const e of esperados) {
    expect(
      r.paradas.some((p) => e.test(p.nombre)),
      `${donde}: con Tab no se llegó a «${e}»; paradas: ${r.paradas.map((p) => p.nombre || `<${p.tag.toLowerCase()}>`).join(' > ')}`,
    ).toBe(true)
  }
  // Shift+Tab también retrocede sin perder el foco.
  for (let i = 0; i < Math.min(3, r.paradas.length); i++) await apretar(page, 'Shift+Tab', `${donde}, con Shift+Tab`)
  return r
}

/** Tab hasta que el foco cae en un elemento cuyo nombre coincide. */
async function tabHasta(page: Page, nombre: RegExp | ((p: Parada) => boolean), donde: string): Promise<string[]> {
  const recorrido: string[] = []
  for (let i = 0; i < MAX_TABS; i++) {
    const p = await apretar(page, 'Tab', `${donde}, después de: ${recorrido.slice(-4).join(' > ') || 'el inicio'}`)
    recorrido.push(p.nombre || `<${p.tag.toLowerCase()}>`)
    if (typeof nombre === 'function' ? nombre(p) : nombre.test(p.nombre)) return recorrido
  }
  throw new Error(`Con Tab no se llegó a «${String(nombre)}» (${donde}) en ${MAX_TABS} pasos; recorrido: ${recorrido.join(' > ')}`)
}

for (const ancho of ANCHOS) {
  test.describe(`LS92 teclado público · ${ancho} px`, () => {
    test.use({ viewport: { width: ancho, height: 844 } })

    test('portada: salto al contenido, menú, campo del código y CTA del docente', async ({ page }) => {
      await page.goto('/')
      await page.waitForLoadState('networkidle').catch(() => {})
      await recorridoLimpio(page, `portada ${ancho}`, [])
    })

    test('/precios: cada CTA se alcanza con Tab', async ({ page }) => {
      await page.goto('/precios')
      await page.waitForLoadState('networkidle').catch(() => {})
      await recorridoLimpio(page, `/precios ${ancho}`, [])
    })

    test('/profes: cada CTA se alcanza con Tab', async ({ page }) => {
      await page.goto('/profes')
      await page.waitForLoadState('networkidle').catch(() => {})
      await recorridoLimpio(page, `/profes ${ancho}`, [])
    })

    test('/sign-in: enlaces legales y botón de Google, sin apretarlo', async ({ page }) => {
      await page.goto('/sign-in')
      await page.waitForLoadState('networkidle').catch(() => {})
      await recorridoLimpio(page, `sign-in ${ancho}`, [])
    })

    test('/aula/<codigo> como invitado: nombre, unirse con Enter y llegar a la primera tarea', async ({ page }) => {
      test.setTimeout(180_000)
      await page.goto(`/aula/${grupo!.codigo}`)
      await page.waitForLoadState('networkidle').catch(() => {})
      await recorridoLimpio(page, `/aula ${ancho}`, [])
      // Sin mouse: Tab hasta el campo del nombre, se escribe, y Enter manda el formulario.
      await page.goto(`/aula/${grupo!.codigo}`)
      await tabHasta(page, (p) => p.tag === 'INPUT', 'el campo del nombre')
      await expect(page.locator(':focus')).toBeVisible()
      await page.keyboard.type(`Invitado ${SUFIJO} ${ancho}`)
      await page.keyboard.press('Enter')
      await page.waitForURL(/\/aulas/, { timeout: 60_000 })
      await page.waitForLoadState('networkidle').catch(() => {})
      const id = (await (await page.request.get('/api/student/viewer')).json()) as { id?: string }
      if (id.id) ids.push(id.id)
      // La primera tarea se alcanza con Tab.
      const dialogo = page.getByRole('dialog')
      if (await dialogo.isVisible({ timeout: 5_000 }).catch(() => false)) {
        await page.keyboard.press('Escape')
        await expect(dialogo).toBeHidden()
      }
      await tabHasta(page, /^(Empezar tarea|Hacer otro intento)$/, '/aulas hasta la primera tarea')
      await expect(page.locator(':focus')).toBeVisible()
      const p = await parada(page)
      expect(p.indicador, 'el foco de «Empezar tarea» no se ve (ni outline ni box-shadow)').toBe(true)
    })
  })
}
