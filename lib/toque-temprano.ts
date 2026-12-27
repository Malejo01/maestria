/**
 * EQC2.2 · Un toque antes de que la página responda no se pierde. No hay script propio: el botón apunta con
 * `popovertarget` a un aviso, y abrirlo lo hace el navegador sin JavaScript (con clic o Enter; desplazar la pantalla no
 * cuenta). El aviso abierto ES la anotación: vive en el documento, se va al navegar y no guarda nada de nadie. Al
 * activarse la página, el componente lo lee, lo cierra y cumple el toque.
 */

/**
 * ¿Hay un toque anotado en este aviso? Lo cierra: se toma una sola vez. No vence por tiempo: el aviso prometió abrir y sigue en
 * pantalla; quien desiste lo cierra (tocando afuera o con Escape) y ahí deja de estar anotado.
 */
export function tomarToqueTemprano(aviso: HTMLElement | null): boolean {
  if (!aviso) return false
  try {
    if (!aviso.matches(':popover-open')) return false
    aviso.hidePopover()
  } catch {
    return false // Un navegador sin popover: no anotó nada.
  }
  return true
}
