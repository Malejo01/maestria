'use client'

import { useSyncExternalStore } from 'react'

/**
 * L56 (C674, C677) · El link recién generado y la lista de «Invitaciones sin usar» son componentes hermanos: acá se cuentan qué
 * invitación está a la vista y cuál se revocó. `clave` es la ruta que genera (una por instituto). Solo ids: nunca el token.
 */
export const INVITACIONES_DE_LA_COORDINACION = '/api/teacher/institucion/invitaciones'

const aLaVista = new Map<string, number>()
const cambios = new Set<() => void>()
const revocaciones = new Set<(clave: string, id: number) => void>()

export function publicarLinkALaVista(clave: string, id: number | null): void {
  if (id === null) aLaVista.delete(clave)
  else aLaVista.set(clave, id)
  cambios.forEach((avisar) => avisar())
}

const suscribir = (avisar: () => void) => {
  cambios.add(avisar)
  return () => void cambios.delete(avisar)
}

export function useIdDelLinkALaVista(clave: string): number | null {
  return useSyncExternalStore(suscribir, () => aLaVista.get(clave) ?? null, () => null)
}

export function avisarInvitacionRevocada(clave: string, id: number): void {
  revocaciones.forEach((escuchar) => escuchar(clave, id))
}

export function alRevocarInvitacion(clave: string, hacer: (id: number) => void): () => void {
  const escuchar = (de: string, id: number) => {
    if (de === clave) hacer(id)
  }
  revocaciones.add(escuchar)
  return () => void revocaciones.delete(escuchar)
}
