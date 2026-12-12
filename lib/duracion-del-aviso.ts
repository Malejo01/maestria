/**
 * LS405 · Cuánto dura un aviso emergente. Radix lo cierra a los 5 s y ya lo pausa con el mouse encima, con el foco adentro y al
 * perder el foco la ventana. Un aviso de error largo se iba antes de poder leerse: acá se calcula ~1 s por cada 15 caracteres, con
 * un mínimo y un tope. Los avisos que no son de error siguen con el tiempo por defecto (`undefined`).
 */
export const DURACION_MINIMA_ERROR_MS = 8000
export const DURACION_MAXIMA_MS = 30_000
const CARACTERES_POR_SEGUNDO = 15

type Aviso = { variant?: string | null; title?: unknown; description?: unknown; duration?: number }

const largo = (x: unknown): number => (typeof x === 'string' ? x.length : 0)

export function duracionDelAviso(aviso: Aviso): number | undefined {
  if (typeof aviso.duration === 'number') return aviso.duration
  if (aviso.variant !== 'destructive') return undefined
  const segundos = Math.ceil((largo(aviso.title) + largo(aviso.description)) / CARACTERES_POR_SEGUNDO)
  return Math.min(DURACION_MAXIMA_MS, Math.max(DURACION_MINIMA_ERROR_MS, segundos * 1000))
}
