/**
 * LS468 · Foco después de una acción que saca del documento el elemento enfocado (WCAG 2.4.3).
 *
 * Quitar a un alumno, borrar una tarea, cerrar un aviso, aprobar una corrección: el botón que se tocó desaparece y el foco cae en
 * `<body>`; quien navega con teclado o lector de pantalla vuelve a empezar de arriba. En vez de cablear cada pantalla, se mira el
 * documento: se recuerda el último control tocado (fuera de diálogos y menús) y, si el elemento que lo contiene sale del DOM y el foco
 * queda perdido, se lo lleva a:
 *  1. el hermano siguiente del mismo tipo que lo que se sacó (el siguiente de la lista);
 *  2. si no hay, el anterior (era el último);
 *  3. si no hay ninguno (la lista quedó vacía), el encabezado de la sección que lo contenía (`aria-labelledby`) o, si no, el contenedor.
 * Nunca se pisa un foco que ya está en otro control.
 *
 * Este archivo es de DOM sin estado: `components/sistema/foco-tras-quitar.tsx` lo conecta al documento.
 */

export const ENFOCABLE =
  'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"]),[role="button"]:not([aria-disabled="true"])'

/** Capas que se llevan el foco por su cuenta (Radix las maneja): lo que se toca adentro no cuenta como «el control que se tocó». */
const CAPAS = '[role="dialog"],[role="alertdialog"],[role="menu"],[aria-modal="true"],[data-radix-popper-content-wrapper]'
/** Popups que Radix dibuja aparte (Select, combobox, tooltip, listbox): sus ítems no son «el control que se tocó». */
const POPUPS = '[data-radix-popper-content-wrapper],[data-radix-portal],[role="listbox"],[role="option"],[role="tooltip"],[role="combobox"]'

export const estaEnUnaCapa = (el: Element): boolean => el.closest(CAPAS) !== null

const visible = (el: HTMLElement): boolean => !el.hidden && el.closest('[hidden],[inert],[aria-hidden="true"]') === null

/** El elemento mismo o el primer descendiente al que se le puede dar foco. */
export function primerEnfocable(nodo: Node | null): HTMLElement | null {
  if (!(nodo instanceof HTMLElement) || !visible(nodo)) return null
  if (nodo.matches(ENFOCABLE)) return nodo
  for (const candidato of nodo.querySelectorAll<HTMLElement>(ENFOCABLE)) if (visible(candidato)) return candidato
  return null
}

/** El encabezado de la sección que contenía la lista (`aria-labelledby`), o el propio contenedor; nunca `body`. */
export function contenedorDeLaLista(padre: Element | null, doc: Document = document): HTMLElement | null {
  for (let el: Element | null = padre; el && el !== doc.body && el !== doc.documentElement; el = el.parentElement) {
    const id = el.getAttribute('aria-labelledby')
    const titulo = id ? doc.getElementById(id.split(/\s+/)[0]) : null
    if (titulo instanceof HTMLElement) return titulo
  }
  if (padre instanceof HTMLElement && padre !== doc.body && padre !== doc.documentElement) return padre
  return doc.getElementById('contenido')
}

export type Salida = { quitado: Element; padre: Element | null; siguiente: Node | null; anterior: Node | null }

/** A dónde va el foco cuando `quitado` salió de `padre`. */
export function destinoTrasQuitar(salida: Salida, doc: Document = document): HTMLElement | null {
  const { quitado, padre } = salida
  const mismoTipo = (n: Node | null): n is Element => n instanceof Element && n.tagName === quitado.tagName && n.isConnected
  for (let n = salida.siguiente; n; n = n.nextSibling) {
    if (!mismoTipo(n)) continue
    const destino = primerEnfocable(n)
    if (destino) return destino
  }
  for (let n = salida.anterior; n; n = n.previousSibling) {
    if (!mismoTipo(n)) continue
    const destino = primerEnfocable(n)
    if (destino) return destino
  }
  return contenedorDeLaLista(padre?.isConnected ? padre : null, doc)
}

/** Da el foco a `destino`; a un contenedor o encabezado sin foco propio se le pone `tabindex="-1"` para poder recibirlo. */
export function enfocar(destino: HTMLElement): void {
  if (!destino.matches(ENFOCABLE) && !destino.hasAttribute('tabindex')) destino.setAttribute('tabindex', '-1')
  destino.focus()
}

const TOCABLE = 'button,a[href],[role="button"],input,select,textarea,summary,[tabindex]'
/** Cuánto se espera, desde que se fue el control, a que Radix termine de cerrar su diálogo y suelte el foco. */
export const ESPERA_MAXIMA_MS = 1500
const REINTENTOS_MS = [0, 60, 200, 500, 1000]

/**
 * Conecta lo anterior al documento: recuerda el último control tocado y, cuando el elemento que lo contiene sale del DOM y el foco
 * queda perdido, lo lleva a `destinoTrasQuitar`. Devuelve cómo desconectar.
 *
 * El foco pasa por un diálogo de confirmación antes de que la fila se vaya (y al cerrarse Radix intenta devolverlo al botón, que
 * ya no está): por eso la mudanza se reintenta un rato en vez de hacerse una sola vez. Se cancela en cuanto el foco está en otro
 * control (la persona siguió con el teclado) o si cambió la ruta (de eso se ocupa `foco-al-navegar`).
 */
export function conectarFocoTrasQuitar(doc: Document = document): () => void {
  const win = doc.defaultView
  if (!win) return () => {}
  const ruta = () => `${win.location.pathname}${win.location.search}`
  let ultimo: { el: HTMLElement; ruta: string } | null = null
  let pendiente: { salida: Salida; desde: number } | null = null
  const temporizadores = new Set<number>()
  const cancelarTemporizadores = () => {
    for (const id of temporizadores) win.clearTimeout(id)
    temporizadores.clear()
  }

  const recordar = (el: EventTarget | null) => {
    if (!(el instanceof HTMLElement) || el === doc.body || estaEnUnaCapa(el) || el.closest(POPUPS)) return
    ultimo = { el, ruta: ruta() }
  }
  const alEnfocar = (e: FocusEvent) => recordar(e.target)
  // Safari y Firefox en Mac no enfocan un botón al tocarlo: el clic también cuenta.
  const alTocar = (e: MouseEvent) => recordar(e.target instanceof Element ? e.target.closest(TOCABLE) : null)
  // Un toque fuera de todo control (y fuera de las capas) suelta el foco: el control recordado ya no lo tenía.
  const alPresionar = (e: Event) => {
    const t = e.target
    if (!(t instanceof Element) || estaEnUnaCapa(t) || t.closest(POPUPS) || t.closest(TOCABLE)) return
    ultimo = null
    pendiente = null
    cancelarTemporizadores()
  }
  // El foco se fue a ninguna parte (body) sin que el control saliera del DOM: ya no lo tenía.
  const alSoltar = (e: FocusEvent) => {
    if (e.relatedTarget || !ultimo || e.target !== ultimo.el) return
    const el = ultimo.el
    const id = win.setTimeout(() => {
      temporizadores.delete(id)
      if (ultimo?.el === el && el.isConnected && doc.activeElement !== el) ultimo = null
    }, 0)
    temporizadores.add(id)
  }

  const intentar = () => {
    if (!pendiente) return
    if (doc.activeElement && doc.activeElement !== doc.body && doc.activeElement.isConnected) {
      // En un diálogo que todavía se está cerrando: se espera. En cualquier otro control: la persona ya siguió.
      if (!estaEnUnaCapa(doc.activeElement)) pendiente = null
      return
    }
    const destino = ultimo?.el.isConnected ? ultimo.el : destinoTrasQuitar(pendiente.salida, doc)
    pendiente = null
    if (destino) enfocar(destino)
  }

  const alCambiar = (registros: MutationRecord[]) => {
    if (!ultimo) return
    for (const r of registros) {
      for (const nodo of r.removedNodes) {
        if (!(nodo instanceof Element) || !ultimo || !nodo.contains(ultimo.el)) continue
        // Recreado no es quitado: si en el mismo lote entró otro elemento igual en el mismo lugar (cambio de key, Suspense), es un remonte.
        const recreado = registros.some((o) => o.target === r.target && [...o.addedNodes].some((n) => n instanceof Element && n.tagName === nodo.tagName))
        if (recreado) {
          ultimo = null
          continue
        }
        if (ultimo.ruta !== ruta()) {
          ultimo = null
          continue
        }
        pendiente = { salida: { quitado: nodo, padre: r.target instanceof Element ? r.target : null, siguiente: r.nextSibling, anterior: r.previousSibling }, desde: Date.now() }
        const actual = pendiente
        cancelarTemporizadores()
        // Primero un cuadro de animación: si la pantalla maneja su propio foco (el cuestionario), lo hace antes y acá no se toca.
        const cuadro = win.setTimeout(() => {
          temporizadores.delete(cuadro)
          if (pendiente === actual) intentar()
        }, 20)
        temporizadores.add(cuadro)
        for (const ms of REINTENTOS_MS.slice(1)) {
          const id = win.setTimeout(() => {
            temporizadores.delete(id)
            if (pendiente === actual && Date.now() - actual.desde <= ESPERA_MAXIMA_MS) intentar()
          }, ms)
          temporizadores.add(id)
        }
      }
    }
    // Un diálogo que se desmonta también es un cambio del DOM: si ya había una mudanza pendiente, se reintenta ya.
    if (pendiente && Date.now() - pendiente.desde > 20) intentar()
  }

  const observador = new win.MutationObserver(alCambiar)
  observador.observe(doc.body, { childList: true, subtree: true })
  doc.addEventListener('focusin', alEnfocar, true)
  doc.addEventListener('click', alTocar, true)
  doc.addEventListener('pointerdown', alPresionar, true)
  doc.addEventListener('mousedown', alPresionar, true)
  doc.addEventListener('focusout', alSoltar, true)
  return () => {
    observador.disconnect()
    doc.removeEventListener('focusin', alEnfocar, true)
    doc.removeEventListener('click', alTocar, true)
    doc.removeEventListener('pointerdown', alPresionar, true)
    doc.removeEventListener('mousedown', alPresionar, true)
    doc.removeEventListener('focusout', alSoltar, true)
    cancelarTemporizadores()
  }
}
