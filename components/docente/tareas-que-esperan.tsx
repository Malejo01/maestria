'use client'

import { useCallback, useEffect, useState } from 'react'
import { cuantasLeEsperan } from '@/components/docente/le-llega'
import { EVENTO_TAREA_MANDADA } from '@/lib/eventos'
import { pedirJson } from '@/lib/pedir-json'
import { MIS_ALUMNOS } from '@/lib/textos'

/**
 * EQB23.1 · «Ya le mandaste 1 tarea. La va a ver cuando entre.», en la ficha de quien todavía no entregó nada.
 * Lee la lista de tareas del grupo (la ruta de siempre). Si no se puede leer, no se dice nada: es solo un aviso.
 */
export function TareasQueEsperan({ classroomId, userId, invitacionId }: { classroomId: number | number[]; userId?: string; invitacionId?: number }) {
  // EQC8.4: quien está en varios grupos tiene tareas en cada uno. Como texto, para no releer en cada dibujo.
  const grupos = [classroomId].flat().join(',')
  const [cantidad, setCantidad] = useState(0)
  // Si se manda una tarea desde la misma ficha, se vuelve a contar.
  const [vez, setVez] = useState(0)
  const releer = useCallback(() => setVez((v) => v + 1), [])
  useEffect(() => {
    window.addEventListener(EVENTO_TAREA_MANDADA, releer)
    return () => window.removeEventListener(EVENTO_TAREA_MANDADA, releer)
  }, [releer])

  useEffect(() => {
    let vigente = true
    void Promise.all(grupos.split(',').map((id) => pedirJson<{ assignments?: Record<string, unknown>[] }>(`/api/teacher/classrooms/${id}/assignments`))).then((respuestas) => {
      // Con un grupo sin leer la cuenta quedaría corta: no se dice nada.
      if (!vigente || respuestas.some((r) => 'error' in r)) return
      const filas = respuestas.flatMap((r) => ('error' in r ? [] : (r.data.assignments ?? [])))
      const destino = userId !== undefined ? { userId } : { invitacionId: invitacionId as number }
      setCantidad(cuantasLeEsperan(filas, destino, Date.now()))
    })
    return () => {
      vigente = false
    }
  }, [grupos, userId, invitacionId, vez])

  if (cantidad === 0) return null
  return (
    <p className="cuerpo-s mt-2 text-texto" data-tareas-que-esperan>
      {userId !== undefined ? MIS_ALUMNOS.tareasSinEntregar(cantidad) : MIS_ALUMNOS.tareasQueEsperan(cantidad)}
    </p>
  )
}
