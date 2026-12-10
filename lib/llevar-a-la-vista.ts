/**
 * BM2h · Lleva a la vista lo que acaba de aparecer (la materia recién creada):
 * el aviso flotante puede quedar fuera de la pantalla, la tarjeta no.
 * Sin animación (no hace falta mirar movimiento reducido) y sin error si todavía no está.
 */
export function llevarALaVista(selector: string, doc: Document = document): boolean {
  const el = doc.querySelector(selector)
  if (!el || typeof (el as HTMLElement).scrollIntoView !== 'function') return false
  el.scrollIntoView({ block: 'center', behavior: 'auto' })
  return true
}
