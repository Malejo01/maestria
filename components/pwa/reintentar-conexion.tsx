'use client'

import { Boton } from '@/components/sistema/boton'
import { PWA } from '@/lib/textos'

/** Vuelve a la página que se quería abrir (o al inicio). */
export function ReintentarConexion() {
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- recarga completa a propósito: sin conexión el router del cliente no puede navegar
  return <Boton onClick={() => (location.pathname === '/sin-conexion' ? location.assign('/') : location.reload())}>{PWA.sinConexion.reintentar}</Boton>
}
