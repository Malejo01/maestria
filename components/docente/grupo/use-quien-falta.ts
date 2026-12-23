'use client'

import { useCallback, useState } from 'react'
import { pedirJson } from '@/lib/pedir-json'
import { sigueVigente, useCargaInicial, type Vigencia } from '@/lib/use-carga-inicial'

/**
 * CE5 · Quién falta en las tarjetas visibles, con UN pedido por grupo (no uno por tarea).
 * Si falla (el servidor ya lo registra), no hay nombres a la vista: «Quién falta (N)» sigue andando al desplegar.
 * `repetirCon` cambia cuando cambian las entregas, para leer de nuevo.
 */
export function useQuienFaltaDelGrupo(grupoId: number, tareaIds: readonly number[], repetirCon: string): Map<number, string[]> {
  const [porTarea, setPorTarea] = useState<Map<number, string[]>>(new Map())
  const clave = tareaIds.join(',')

  const leer = useCallback(
    async (v?: Vigencia) => {
      const res = await pedirJson<{ tareas: { tareaId: number; faltan: string[] }[] }>(`/api/teacher/classrooms/${grupoId}/quien-falta?tareas=${clave}`)
      if (!sigueVigente(v)) return
      if ('error' in res) {
        setPorTarea(new Map())
        return
      }
      setPorTarea(new Map((res.data.tareas ?? []).map((t) => [t.tareaId, t.faltan])))
    },
    [grupoId, clave],
  )

  useCargaInicial(leer, { activo: tareaIds.length > 0, repetirCon })
  return porTarea
}
