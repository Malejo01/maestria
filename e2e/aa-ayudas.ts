/**
 * EQF1 · Lo que pide WCAG 2.2 AA y axe no mira: que entre en 320 px (1.4.10), que aguante el texto espaciado (1.4.12), que el foco no
 * quede tapado por una barra fija (2.4.11) y que haya dónde tocar (2.5.8). Cada función devuelve los problemas en palabras.
 */
import type { Page } from '@playwright/test'

const ESPACIADO = '*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-bottom:2em!important}'

/** Lo que se sale de la pantalla y no está adentro de algo que se desplaza de costado, y los textos cortados. */
function mirarElAncho(page: Page) {
  return page.evaluate(() => {
    const quien = (e: Element) => `<${e.tagName.toLowerCase()}> «${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 60)}»`
    const ancho = document.documentElement.clientWidth
    const visible = (e: Element) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !e.closest('nextjs-portal, .sr-only, .katex, [aria-hidden="true"]')
    const contenido = (e: Element) => {
      for (let p = e.parentElement; p; p = p.parentElement) if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(p).overflowX)) return true
      return false
    }
    const afuera: string[] = []
    const cortados: string[] = []
    if (document.documentElement.scrollWidth > ancho + 1) afuera.push(`la página mide ${document.documentElement.scrollWidth} px`)
    for (const e of document.body.querySelectorAll('*')) {
      if (!visible(e)) continue
      const r = e.getBoundingClientRect()
      if (r.width < 1 || r.height < 1) continue
      const texto = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())
      if (r.right > ancho + 1 && r.left < ancho && !contenido(e)) afuera.push(`${quien(e)} llega a ${Math.round(r.right)} px`)
      const s = getComputedStyle(e)
      if (texto && /(hidden|clip)/.test(s.overflowX + s.overflowY) && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2)) cortados.push(quien(e))
    }
    return { afuera: [...new Set(afuera)].slice(0, 8), cortados: [...new Set(cortados)] }
  })
}

export async function entraEn320(page: Page, etiqueta: string): Promise<string[]> {
  const antes = page.viewportSize()!
  await page.setViewportSize({ width: 320, height: 640 })
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const { afuera } = await mirarElAncho(page)
  await page.setViewportSize(antes)
  return afuera.map((x) => `${etiqueta} · 320 px · ${x}`)
}

/** Solo cuenta lo que se corta POR espaciar el texto: lo que ya venía con puntos suspensivos es a propósito. */
export async function aguantaElEspaciado(page: Page, etiqueta: string): Promise<string[]> {
  const antes = await mirarElAncho(page)
  const estilo = await page.addStyleTag({ content: ESPACIADO })
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const despues = await mirarElAncho(page)
  await estilo.evaluate((e) => (e as HTMLStyleElement).remove())
  const nuevos = (a: string[], b: string[]) => b.filter((x) => !a.includes(x))
  return [...nuevos(antes.afuera, despues.afuera), ...nuevos(antes.cortados, despues.cortados).map((x) => `se corta ${x}`)].map((x) => `${etiqueta} · texto espaciado · ${x}`)
}

/** Menos de 24×24 y con otro a menos de 24 px de centro a borde (la excepción de la norma). Los enlaces adentro de una oración no cuentan. */
export async function hayDondeTocar(page: Page, etiqueta: string): Promise<string[]> {
  const chicos = await page.evaluate(() => {
    const modal = [...document.querySelectorAll('[role="dialog"]')].filter((d) => d.checkVisibility()).at(-1)
    const todos = [...(modal ?? document).querySelectorAll('a[href], button, input, select, textarea, summary, [role="button"], [role="radio"], [role="checkbox"], [role="tab"]')]
      .filter((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !e.closest('nextjs-portal, .sr-only') && !e.classList.contains('sr-only'))
      .map((e) => ({ e, r: ((e as HTMLInputElement).labels?.[0] ?? e).getBoundingClientRect() }))
      .filter(({ r }) => r.width > 1 && r.height > 1)
    return todos
      .filter(({ e, r }) => {
        if (r.width >= 23.5 && r.height >= 23.5) return false
        if (getComputedStyle(e).display === 'inline' && [...(e.parentElement?.childNodes ?? [])].some((n) => n.nodeType === 3 && n.textContent!.trim())) return false
        const x = r.x + r.width / 2
        const y = r.y + r.height / 2
        return todos.some((o) => o.e !== e && !o.e.contains(e) && !e.contains(o.e) && Math.hypot(Math.max(o.r.left - x, 0, x - o.r.right), Math.max(o.r.top - y, 0, y - o.r.bottom)) < 12)
      })
      .map(({ e, r }) => `«${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 50)}» mide ${Math.round(r.width)}×${Math.round(r.height)}`)
  })
  return chicos.map((x) => `${etiqueta} · dónde tocar · ${x}`)
}

/** Recorre con Tab, ida y vuelta, y avisa si lo enfocado queda tapado entero por otra cosa (la barra de abajo, el encabezado, el botón de reportar). */
export async function elFocoSeVe(page: Page, etiqueta: string, pasos = 60): Promise<string[]> {
  const tapados = new Set<string>()
  for (const [tecla, sentido] of [['Tab', 'con Tab'], ['Shift+Tab', 'con Shift+Tab']] as const) {
    await page.evaluate((abajo) => {
      ;(document.activeElement as HTMLElement | null)?.blur()
      for (const e of [document.scrollingElement!, ...document.querySelectorAll('[role="dialog"]')]) e.scrollTo(0, abajo ? e.scrollHeight : 0)
    }, tecla !== 'Tab')
    let primero = ''
    for (let i = 0; i < pasos; i++) {
      await page.keyboard.press(tecla)
      // El navegador desplaza la página al enfocar: se mira en el cuadro siguiente.
      const r = await page.evaluate(async () => {
        await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))
        const e = document.activeElement
        if (!e || e === document.body || e.closest('nextjs-portal') || e.tagName === 'NEXTJS-PORTAL') return null
        const w = window as unknown as { __foco?: Map<Element, number> }
        const vistos = (w.__foco ??= new Map())
        if (!vistos.has(e)) vistos.set(e, vistos.size)
        const nombre = `«${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 60)}»`
        // El control escondido (una casilla `sr-only`) se ve por su etiqueta; un campo de texto, por sí mismo.
        const propio = e.getBoundingClientRect()
        const etiquetaDe = propio.width < 4 || propio.height < 4 ? (e as HTMLInputElement).labels?.[0] : undefined
        const b = (etiquetaDe ?? e).getBoundingClientRect()
        const puntos = [0.1, 0.5, 0.9].flatMap((x) => [0.1, 0.5, 0.9].map((y) => [b.left + b.width * x, b.top + b.height * y] as const))
        const seVe = puntos.some(([x, y]) => {
          const arriba = document.elementFromPoint(x, y)
          return !!arriba && (e.contains(arriba) || !!etiquetaDe?.contains(arriba))
        })
        const tapa = seVe ? '' : document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)
        const donde = seVe ? '' : ` (${Math.round(b.top)}–${Math.round(b.bottom)} px, detrás de ${tapa ? `<${tapa.tagName.toLowerCase()}> «${(tapa.textContent ?? '').trim().slice(0, 30)}»` : 'nada: fuera de la pantalla'})`
        return { nombre: nombre + donde, seVe, clave: String(vistos.get(e)) }
      })
      if (!r) continue
      if (r.clave === primero) break
      primero ||= r.clave
      if (!r.seVe) tapados.add(`${r.nombre}, ${sentido}`)
    }
  }
  return [...tapados].map((x) => `${etiqueta} · foco tapado · ${x}`)
}

/** Las cuatro, a 390 px y con la pantalla baja (un celular chico con el teclado del sistema o el navegador con barras). */
export async function loQueAxeNoMira(page: Page, etiqueta: string): Promise<string[]> {
  await page.setViewportSize({ width: 390, height: 640 })
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))).then(() => {}).catch(() => {}))
  return [...(await entraEn320(page, etiqueta)), ...(await aguantaElEspaciado(page, etiqueta)), ...(await hayDondeTocar(page, etiqueta)), ...(await elFocoSeVe(page, etiqueta))]
}
