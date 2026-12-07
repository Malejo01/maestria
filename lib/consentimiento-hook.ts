'use client'

import { useSyncExternalStore } from 'react'
import { EVENTO_CONSENTIMIENTO, leerConsentimientoDelNavegador, type Consentimiento } from '@/lib/consentimiento-cookies'

export type EstadoConsentimiento = Consentimiento | 'sin_elegir' | 'pendiente'

function suscribirse(avisar: () => void) {
  window.addEventListener(EVENTO_CONSENTIMIENTO, avisar)
  return () => window.removeEventListener(EVENTO_CONSENTIMIENTO, avisar)
}

/** 'pendiente' en el servidor y en la hidratación: no se dibuja nada hasta saber. */
export function useConsentimiento(): EstadoConsentimiento {
  return useSyncExternalStore(
    suscribirse,
    () => leerConsentimientoDelNavegador() ?? 'sin_elegir',
    () => 'pendiente',
  )
}
