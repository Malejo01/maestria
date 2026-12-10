'use client'

import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'

/**
 * LS99 · «Subir el programa» trae el asistente de materia, que pesa: no viaja con las pantallas del docente, se baja al
 * abrirlo. Para que el primer clic no espere a la red, el botón lo precarga al acercarse el puntero o al recibir foco.
 */
let pedido: Promise<typeof import('@/components/docente/subir-programa')> | null = null
// Un solo pedido compartido: la precarga, el gancho y el `dynamic` esperan lo mismo. Un pedido que falla no se guarda:
// la próxima vez (otro hover, abrir el diálogo) se vuelve a pedir.
const cargarSubirPrograma = () =>
  (pedido ??= import('@/components/docente/subir-programa').catch((error) => {
    pedido = null
    throw error
  }))

export const SubirPrograma = dynamic(() => cargarSubirPrograma().then((m) => m.SubirPrograma), { ssr: false })

/** Para `onPointerEnter` y `onFocus` del botón que lo abre: la bajada ya empezó cuando llega el clic. */
export function precargarSubirPrograma(): void {
  // Sin red, el fallo real lo muestra el `dynamic` al abrir; acá no puede quedar como promesa rechazada sin atender.
  cargarSubirPrograma().catch(() => {})
}

/** `true` mientras el diálogo se pidió (`activo`) y todavía no terminó de bajar: el botón lo dice con `aria-busy`. */
export function useSubirProgramaCargando(activo: boolean): boolean {
  const [listo, setListo] = useState(false)
  useEffect(() => {
    if (!activo || listo) return
    let vigente = true
    // Si no llegó, el botón deja de estar «ocupado» (el `dynamic` vuelve a intentar al abrir y muestra su fallo).
    cargarSubirPrograma().then(
      () => {
        if (vigente) setListo(true)
      },
      () => {
        if (vigente) setListo(true)
      },
    )
    return () => {
      vigente = false
    }
  }, [activo, listo])
  return activo && !listo
}

/** Las props del botón que abre el diálogo: precarga + `aria-busy` mientras baja. Pisan `onFocus` y `onPointerEnter` del botón: si hace falta uno propio, hay que llamar también a `precargarSubirPrograma`. */
export function propsDelBotonDeSubir(cargando: boolean) {
  return {
    onPointerEnter: precargarSubirPrograma,
    onFocus: precargarSubirPrograma,
    'aria-busy': cargando || undefined,
  } as const
}
