'use client'

import { useCallback, useRef, useState } from 'react'

/**
 * LS454 · Un envío al servidor a la vez.
 *
 * `enviar(accion)` corre `accion` y, mientras no termine, ignora cualquier otro `enviar` (el segundo clic de un doble clic, Enter en
 * un campo mientras el botón ya está apagado). La traba es una ref que se pone en el mismo evento: un `useState` solo no alcanza
 * porque el segundo clic llega antes de que React vuelva a dibujar. `ocupado` es el espejo para dibujar: botón `disabled`,
 * `aria-busy` y el texto «Guardando…».
 *
 * Se destraba siempre, también si `accion` falla o tira: el botón no queda muerto. Devuelve lo que devuelve `accion`, o `undefined`
 * si había otro envío en curso (para distinguir «lo ignoré» de «terminó»).
 */
export function useEnvioUnico() {
  const enCurso = useRef(false)
  const [ocupado, setOcupado] = useState(false)

  const enviar = useCallback(async <T,>(accion: () => Promise<T>): Promise<T | undefined> => {
    if (enCurso.current) return undefined
    enCurso.current = true
    setOcupado(true)
    try {
      return await accion()
    } finally {
      enCurso.current = false
      setOcupado(false)
    }
  }, [])

  return { enviar, ocupado }
}
