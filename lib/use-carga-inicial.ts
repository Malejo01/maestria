import { useEffect } from 'react'

/**
 * LS2 · La carga inicial de una pantalla: llama a `cargar` al montarse (y de nuevo si cambia `cargar` o `repetirCon`).
 *
 * Es el patrón del repo para una carga de datos (fetch → setState) que no dispara `react-hooks/set-state-in-effect`:
 * el efecto no llama a `cargar` en su cuerpo (donde sus `setState` correrían de forma síncrona y encadenarían un
 * render), sino un instante después, en una microtarea. El orden de estados no cambia (la pantalla ya arranca en
 * «cargando») y, si el componente se desmonta o las dependencias cambian antes, la carga vieja no arranca.
 *
 * Sólo para cargas de datos. Un reloj, un valor leído de `localStorage` o un estado que se deriva de una prop NO van acá.
 */
export function useCargaInicial(cargar: () => unknown, opciones: { activo?: boolean; repetirCon?: unknown } = {}): void {
  const { activo = true, repetirCon } = opciones
  useEffect(() => {
    if (!activo) return
    let vigente = true
    queueMicrotask(() => {
      if (vigente) void cargar()
    })
    return () => {
      vigente = false
    }
    // `repetirCon` no se usa adentro: sólo vuelve a disparar la carga.
  }, [cargar, activo, repetirCon])
}
