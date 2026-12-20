/**
 * CE7a · El número de la pestaña «Corregir respuestas (N)» lo lee el navegador (no viene del servidor con la página), así
 * que `router.refresh()` no lo toca. Al guardar una revisión, la pantalla avisa con este evento y la pestaña vuelve a leer.
 */
export const EVENTO_PARA_CORREGIR = 'maestria:para-corregir-cambio'

export function avisarQueCambioLoPendiente(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENTO_PARA_CORREGIR))
}
