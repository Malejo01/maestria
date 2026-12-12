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
