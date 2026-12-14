'use client'

import { useEffect } from 'react'
import { useUltimo } from '@/hooks/use-ultimo'

/**
 * LS377 · Al volver atrás, el navegador puede devolver la página tal como
 * quedó (bfcache): con el estado de «pagando», «abriendo» o «activando» que
 * tenía al irse. Sin esto el botón queda apagado para siempre. Solo avisa
 * cuando la página sale del caché (`persisted`), no en la primera carga.
 */
export function useAlVolverDelCache(alVolver: () => void) {
  const ultimo = useUltimo(alVolver)
  useEffect(() => {
    const alMostrar = (evento: Event) => {
      if ((evento as PageTransitionEvent).persisted) ultimo.current()
    }
    window.addEventListener('pageshow', alMostrar)
    return () => window.removeEventListener('pageshow', alMostrar)
  }, [ultimo])
}
