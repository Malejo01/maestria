'use client'

import { useSyncExternalStore } from 'react'

/** El corte `sm` de Tailwind. */
const CONSULTA = '(min-width: 40rem)'

function suscribir(avisar: () => void) {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {}
  const lista = window.matchMedia(CONSULTA)
  lista.addEventListener('change', avisar)
  return () => lista.removeEventListener('change', avisar)
}

/**
 * EQB2.2b · ¿La pantalla es de `sm` para arriba? Sirve para NO dibujar (y así no dejar en el recorrido
 * con teclado) lo que el CSS solo ocultaría. Sin `matchMedia` (servidor, pruebas) se asume celular.
 */
export function usePantallaAncha(): boolean {
  return useSyncExternalStore(
    suscribir,
    () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(CONSULTA).matches : false),
    () => false,
  )
}
