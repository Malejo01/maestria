'use client'

import { useEffect, useState } from 'react'
import type { ContenidoDeLaMateria } from '@/lib/contenido-de-la-materia-server'
import { MIS_MATERIAS } from '@/lib/textos'

const T = MIS_MATERIAS.borrarDialogo

/**
 * L43 · C553: el texto del diálogo de «Borrar materia». `programId` null = cerrado.
 * Mientras se cuenta, o si la cuenta falla, va el genérico: nunca uno que diga que se borra menos.
 */
export function useDetalleDelBorrado(programId: number | null): string {
  const [cuenta, setCuenta] = useState<{ programId: number; datos: ContenidoDeLaMateria } | null>(null)

  useEffect(() => {
    if (programId === null) return
    const corte = new AbortController()
    fetch(`/api/teacher/programs/${programId}/contenido`, { cache: 'no-store', signal: corte.signal })
      .then(async (res) => {
        if (res.ok) setCuenta({ programId, datos: (await res.json()) as ContenidoDeLaMateria })
      })
      // Sin conexión: queda el genérico.
      .catch(() => setCuenta(null))
    // Al cerrar se olvida: la próxima vez se cuenta de nuevo.
    return () => {
      corte.abort()
      setCuenta(null)
    }
  }, [programId])

  if (programId === null || cuenta?.programId !== programId) return T.detalleSinCuenta
  const { tareas, grupos, alumnos, modalidad } = cuenta.datos
  const nada = tareas === 0 && alumnos === 0 && (modalidad === 'particular' || grupos === 0)
  return nada ? T.detalle : T.detalleConContenido(cuenta.datos)
}
