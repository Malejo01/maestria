'use client'

import { useSyncExternalStore } from 'react'

/** El corte `lg` de Tailwind: hasta ahí las planillas son tarjetas (EQD6.1). */
const CONSULTA = '(min-width: 64rem)'

function suscribir(avisar: () => void) {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {}
  const lista = window.matchMedia(CONSULTA)
  lista.addEventListener('change', avisar)
  return () => lista.removeEventListener('change', avisar)
}

/**
 * EQB2.2b · ¿La pantalla es de `lg` para arriba? Sirve para NO dibujar (y así no dejar en el recorrido
 * con teclado) lo que el CSS solo ocultaría. Sin `matchMedia` (servidor, pruebas) se asume celular.
 */
export function usePantallaAncha(): boolean {
  return useSyncExternalStore(
    suscribir,
    () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(CONSULTA).matches : false),
    () => false,
  )
}
