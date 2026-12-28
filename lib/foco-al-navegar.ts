/**
 * LS403 · Foco después de navegar. Next 16 no mueve el foco al cambiar de pantalla (lo deja «diferido»): si la persona navegó
 * con el teclado desde un enlace que ya no existe (estaba en el contenido anterior), el foco cae en `<body>` y el lector de
 * pantalla vuelve a leer desde arriba. Acá se lo lleva al contenido (`#contenido`, `tabIndex={-1}`), y solo si se perdió:
 * si el foco sigue en un enlace de la barra (que no se desmontó), no se lo toca.
 */

type Doc = Pick<Document, 'activeElement' | 'body' | 'getElementById'>

/** `true` si el foco no está en ningún elemento útil: ni hay uno, ni es el `body`, ni sigue conectado al documento. */
export function focoPerdido(doc: Pick<Document, 'activeElement' | 'body'>): boolean {
  const activo = doc.activeElement
  return !activo || activo === doc.body || !activo.isConnected
}

/** Lleva el foco al contenido si se perdió. Devuelve `true` si lo movió. Sin desplazar la pantalla: Next ya hizo el scroll. */
export function recuperarFoco(doc: Doc, idDelContenido = 'contenido'): boolean {
  if (!focoPerdido(doc)) return false
  const contenido = doc.getElementById(idDelContenido)
  if (!contenido) return false
  contenido.focus({ preventScroll: true })
  return true
}

/**
 * LS444 · Lleva el foco al encabezado de la pantalla (el `<h1>` del contenido) o, si no hay, al propio contenido. Es adonde va el
 * foco cuando lo que lo tenía desapareció (la tarjeta que se acaba de quitar).
 */
export function focoAlEncabezado(doc: Pick<Document, 'getElementById'>, idDelContenido = 'contenido'): boolean {
  const contenido = doc.getElementById(idDelContenido)
  if (!contenido) return false
  const titulo = contenido.querySelector<HTMLElement>('h1')
  if (titulo) {
    if (!titulo.hasAttribute('tabindex')) titulo.setAttribute('tabindex', '-1')
    titulo.focus({ preventScroll: true })
    return true
  }
  contenido.focus({ preventScroll: true })
  return true
}

/** L37 (C520): el último elemento al que el rescate llevó el foco. No es un lugar que la persona eligió. */
let rescatado: WeakRef<Element> | null = null

/**
 * L37 (C520) · `true` si el foco está donde lo dejó el rescate (y no donde lo puso la persona). Sirve a quien quiere mover el foco
 * después de una respuesta lenta: el encabezado al que lo llevó el rescate no es «otro control que ella eligió».
 */
export function focoDejadoPorElRescate(el: Element | null): boolean {
  return Boolean(el && rescatado?.deref() === el)
}

/** Cuánto se espera después de un cambio del DOM antes de mirar dónde quedó el foco (que Radix termine de devolverlo). */
const ESPERA_DEL_RESCATE_MS = 120

/**
 * LS444 · Rescate del foco: si el elemento que tenía el foco se quitó de la página (borrar un ítem, quitar a un alumno) y el foco
 * quedó en `<body>`, lo lleva al encabezado de la pantalla. No toca nada si el foco está en un elemento que existe, ni si la persona
 * lo sacó a propósito (hizo clic afuera: su último elemento sigue ahí). Devuelve la función que lo desinstala.
 */
export function instalarRescateDeFoco(win: Window & typeof globalThis): () => void {
  const doc = win.document
  let ultimo: Element | null = null
  let pendiente: number | null = null

  const alEnfocar = (evento: FocusEvent) => {
    const el = evento.target as Element | null
    if (el && el !== doc.body) ultimo = el
  }
  const revisar = () => {
    pendiente = null
    // LS444b (revisor): con una capa modal propia abierta, el encabezado de atrás no es lugar para el foco; la capa lo maneja.
    if (doc.querySelector('[aria-modal="true"]')) {
      ultimo = null
      return
    }
    if (ultimo && !ultimo.isConnected && focoPerdido(doc)) {
      ultimo = null
      if (focoAlEncabezado(doc)) rescatado = doc.activeElement ? new WeakRef(doc.activeElement) : null
    }
  }
  const alCambiar = () => {
    if (!ultimo || ultimo.isConnected || pendiente !== null) return
    pendiente = win.setTimeout(revisar, ESPERA_DEL_RESCATE_MS)
  }

  doc.addEventListener('focusin', alEnfocar)
  const observador = new win.MutationObserver(alCambiar)
  observador.observe(doc.body, { childList: true, subtree: true })
  return () => {
    doc.removeEventListener('focusin', alEnfocar)
    observador.disconnect()
    if (pendiente !== null) win.clearTimeout(pendiente)
  }
}
