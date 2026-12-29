'use client'

import { useEffect, useState } from 'react'
import type { ContenidoDeLaMateria } from '@/lib/contenido-de-la-materia-server'
import type { Modalidad } from '@/lib/modalidad'
import { MIS_MATERIAS } from '@/lib/textos'

const T = MIS_MATERIAS.borrarDialogo

/**
 * L43 · C553: el texto del diálogo de «Borrar materia». `programId` null = cerrado: queda el último, que es el que se ve
 * mientras el diálogo sale.
 * Mientras se cuenta, o si la cuenta falla, va el genérico: nunca uno que diga que se borra menos.
 */
export function useDetalleDelBorrado(programId: number | null, modalidad: Modalidad | null): string {
  const [ultimo, setUltimo] = useState('')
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

  let texto = T.detalleSinCuenta(modalidad)
  if (cuenta && cuenta.programId === programId) {
    const { tareas, grupos, alumnos } = cuenta.datos
    const nada = tareas === 0 && alumnos === 0 && (cuenta.datos.modalidad === 'particular' || grupos === 0)
    texto = nada && !cuenta.datos.deCurso ? T.detalle : T.detalleConContenido(cuenta.datos)
  }
  if (programId !== null && texto !== ultimo) setUltimo(texto)
  return programId === null ? ultimo : texto
}
