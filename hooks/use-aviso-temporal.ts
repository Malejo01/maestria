import { useCallback, useEffect, useRef } from 'react'

/**
 * LS82 · Un aviso que se apaga solo («Copiado», «Link copiado»): `programar(fn)` corre `fn` a los `ms`.
 * Programar de nuevo reinicia la cuenta (el primero no corta el segundo) y al desmontar se cancela,
 * así no queda un temporizador que llame a `setState` de una pantalla que ya no está.
 */
export function useAvisoTemporal(ms: number): (alVencer: () => void) => void {
  const id = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (id.current !== null) clearTimeout(id.current)
      id.current = null
    },
    [],
  )
  return useCallback(
    (alVencer: () => void) => {
      if (id.current !== null) clearTimeout(id.current)
      id.current = setTimeout(() => {
        id.current = null
        alVencer()
      }, ms)
    },
    [ms],
  )
}
