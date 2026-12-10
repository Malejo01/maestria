'use client'

import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'

/**
 * LS99 · «Subir el programa» trae el asistente de materia, que pesa: no viaja con las pantallas del docente, se baja al
 * abrirlo. Para que el primer clic no espere a la red, el botón lo precarga al acercarse el puntero o al recibir foco.
 */
let pedido: Promise<typeof import('@/components/docente/subir-programa')> | null = null
// Un solo pedido compartido: la precarga, el gancho y el `dynamic` esperan lo mismo.
const cargarSubirPrograma = () => (pedido ??= import('@/components/docente/subir-programa'))

export const SubirPrograma = dynamic(() => cargarSubirPrograma().then((m) => m.SubirPrograma), { ssr: false })

/** Para `onPointerEnter` y `onFocus` del botón que lo abre: la bajada ya empezó cuando llega el clic. */
export function precargarSubirPrograma(): void {
  void cargarSubirPrograma()
}

/** `true` mientras el diálogo se pidió (`activo`) y todavía no terminó de bajar: el botón lo dice con `aria-busy`. */
export function useSubirProgramaCargando(activo: boolean): boolean {
  const [listo, setListo] = useState(false)
  useEffect(() => {
    if (!activo || listo) return
    let vigente = true
    cargarSubirPrograma().then(() => {
      if (vigente) setListo(true)
    })
    return () => {
      vigente = false
    }
  }, [activo, listo])
  return activo && !listo
}

/** Las props del botón que abre el diálogo: precarga + `aria-busy` mientras baja. */
export function propsDelBotonDeSubir(cargando: boolean) {
  return {
    onPointerEnter: precargarSubirPrograma,
    onFocus: precargarSubirPrograma,
    'aria-busy': cargando || undefined,
  } as const
}
