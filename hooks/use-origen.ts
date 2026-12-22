'use client'

import { useSyncExternalStore } from 'react'

const sinSuscripcion = () => () => {}

/**
 * EQB21.2 · El origen para armar links: vacío en el servidor y al hidratar (mismo HTML en los dos),
 * el dominio enseguida después. Mientras está vacío, lo que lleve el link no se muestra.
 */
export function useOrigen(): string {
  return useSyncExternalStore(sinSuscripcion, () => window.location.origin, () => '')
}
