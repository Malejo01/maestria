'use client'

import { useSearchParams } from 'next/navigation'
import { useSyncExternalStore } from 'react'

const sinSuscripcion = () => () => {}

/**
 * L67-6 · La URL del navegador para una página `force-static`: su HTML se arma sin ella y al hidratar React no corrige
 * atributos. Por eso al hidratar vale lo mismo que en el build (`null`) y recién en el dibujo siguiente, la URL de verdad:
 * así el `href` cambia. El HTML servido es el mismo (no toca el LCP). Va dentro de un `Suspense`, como `useSearchParams`.
 */
export function useParametrosTrasHidratar(): URLSearchParams | null {
  const params = useSearchParams()
  const hidratado = useSyncExternalStore(sinSuscripcion, () => true, () => false)
  return hidratado && params ? new URLSearchParams(params.toString()) : null
}
