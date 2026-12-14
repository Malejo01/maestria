import { useEffect } from 'react'

/**
 * LS2 · La carga inicial de una pantalla: llama a `cargar` al montarse y de nuevo si cambia `cargar` o `repetirCon`.
 *
 * Qué protege, exactamente:
 *  1. Cada carga recibe `{ vigente }`: una función que dice si esa carga sigue siendo la actual. Pasa a `false` cuando
 *     el componente se desmonta o cuando cambian las dependencias (otro grupo, otra tarea…). La carga que ya salió
 *     lo consulta después de cada `await` y, si venció, NO hace `setState`: una respuesta vieja que llega después de
 *     la nueva no la pisa.
 *  2. La carga no arranca dentro del cuerpo del efecto sino en una microtarea (no dispara
 *     `react-hooks/set-state-in-effect`). Con StrictMode (monta, desmonta, monta) la primera se cancela antes de
 *     salir y hay UNA sola carga.
 *
 * Qué NO hace: no aborta el pedido de red (sólo ignora su respuesta) y no toca los recargos manuales
 * («reintentar», «actualizar»), que llaman a `leer()` sin señal y siempre aplican su resultado.
 *
 * Sólo para cargas de datos. Un reloj, un valor leído de `localStorage` o un estado derivado de una prop NO van acá.
 */
export interface Vigencia {
  vigente?: () => boolean
}

/** ¿Esta carga sigue siendo la actual? Sin señal (llamada manual, o un evento que llegó como argumento) siempre sí. */
export function sigueVigente(v?: unknown): boolean {
  const f = (v as Vigencia | null | undefined)?.vigente
  return typeof f !== 'function' || f() !== false
}

export function useCargaInicial(cargar: (vigencia: Required<Vigencia>) => unknown, opciones: { activo?: boolean; repetirCon?: unknown } = {}): void {
  const { activo = true, repetirCon } = opciones
  useEffect(() => {
    if (!activo) return
    let vigente = true
    queueMicrotask(() => {
      if (vigente) void cargar({ vigente: () => vigente })
    })
    return () => {
      vigente = false
    }
  }, [cargar, activo, repetirCon])
}
