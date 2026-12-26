/**
 * EQC2.2 · Un toque antes de que la página responda no se pierde. No hay script propio: el botón apunta con
 * `popovertarget` a un aviso, y abrirlo lo hace el navegador sin JavaScript (con clic o Enter; desplazar la pantalla no
 * cuenta). El aviso abierto ES la anotación: vive en el documento, se va al navegar y no guarda nada de nadie. Al
 * activarse la página, el componente lo lee, lo cierra y cumple el toque.
 */

/** Pasado este tiempo desde que se pidió la página, lo anotado ya no se abre solo: la persona pudo haber desistido. */
export const VENCE_EL_TOQUE_MS = 30_000

/** ¿Hay un toque anotado en este aviso, y sigue valiendo? Lo cierra: se toma una sola vez. */
export function tomarToqueTemprano(aviso: HTMLElement | null, desdeLaCargaMs: number): boolean {
  if (!aviso) return false
  try {
    if (!aviso.matches(':popover-open')) return false
    aviso.hidePopover()
  } catch {
    return false // Un navegador sin popover: no anotó nada.
  }
  return desdeLaCargaMs <= VENCE_EL_TOQUE_MS
}
