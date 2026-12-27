/** AT1 · El atajo «/». Aparte del buscador: se escucha antes de que su código haya llegado (EQC14.1). */

/**
 * ¿Es esta tecla el atajo «/»? Sólo si la persona no está escribiendo en otro campo ni apretando
 * Ctrl, Alt o Cmd.
 */
export function esAtajoDeBusqueda(evento: { key: string; ctrlKey?: boolean; altKey?: boolean; metaKey?: boolean }, escribiendoEnUnCampo: boolean): boolean {
  return evento.key === '/' && !evento.ctrlKey && !evento.altKey && !evento.metaKey && !escribiendoEnUnCampo
}

export function escribiendoEnUnCampo(destino: EventTarget | null): boolean {
  const el = destino as HTMLElement | null
  if (!el || !el.tagName) return false
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)
}

/** Con la app inerte (el cuestionario a pantalla completa) o con un diálogo abierto, «/» no hace nada. */
export function atajoBloqueado(elemento: Element | null): boolean {
  return !!elemento?.closest('[inert]') || !!document.querySelector('[role="dialog"][data-state="open"]')
}
