'use client'

import { useEffect, useLayoutEffect, useRef } from 'react'

/**
 * LS400 · Una capa propia (no Radix, que ya lo hace) tiene que devolver el foco al control que la abrió cuando se
 * cierra: si no, el foco cae en `<body>` y quien navega con teclado o lector de pantalla empieza otra vez de arriba.
 *
 * Con `activa` en true recuerda quién tenía el foco (antes de que la capa se lo lleve); al pasar a false, o al
 * desmontarse, se lo devuelve, pero SÓLO si el foco quedó perdido (en `<body>`): si la capa o la pantalla ya lo
 * mandaron a un control concreto (el botón señalado de un recorrido, por ejemplo), no se lo pisa. Si el control ya
 * no existe, no hace nada.
 */
export function useDevolverElFoco(activa: boolean) {
  const previo = useRef<HTMLElement | null>(null)

  // Layout: corre antes que los efectos que llevan el foco adentro de la capa.
  useLayoutEffect(() => {
    if (!activa) return
    const actual = document.activeElement
    previo.current = actual instanceof HTMLElement && actual !== document.body ? actual : null
  }, [activa])

  // Pasivo: la capa ya salió del DOM cuando esto corre, así que «el foco perdido» ya es `<body>`.
  useEffect(() => {
    if (!activa) return
    return () => {
      const destino = previo.current
      previo.current = null
      if (!destino || !destino.isConnected) return
      const ahora = document.activeElement
      if (!ahora || ahora === document.body) destino.focus({ preventScroll: true })
    }
  }, [activa])
}
