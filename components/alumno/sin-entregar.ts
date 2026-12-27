'use client'

import { useCallback, useSyncExternalStore } from 'react'
import { colaDeGuardadoPara } from '@/hooks/use-pendientes-de-guardado'
import { listarPendientes } from '@/lib/guardado-pendiente'
import type { StudentAssignment } from '@/lib/types'

/**
 * EQD6.2 · ¿Se le puede decir que no la entregó? Cerrada, sin intentos, ya abierta, y él ya estaba en el grupo cuando
 * venció. Sin saber cuándo se sumó, no se dice.
 */
export function noLaEntrego(tarea: Pick<StudentAssignment, 'state' | 'attemptsUsed' | 'dueAt' | 'opensAt'>, sumadoEl: string | undefined, ahora: Date): boolean {
  if (tarea.state !== 'vencida' && tarea.state !== 'cerrada') return false
  if (tarea.attemptsUsed > 0 || !sumadoEl) return false
  if (tarea.opensAt && new Date(tarea.opensAt) > ahora) return false
  return tarea.dueAt === null || new Date(sumadoEl) < new Date(tarea.dueAt)
}

/** Las tareas terminadas que todavía esperan mandarse desde este equipo. `null` mientras no se puede saber (en el servidor). */
export function useEntregasEnElEquipo(viewerId: string | undefined): Set<number> | null {
  const suscribir = useCallback(
    (avisar: () => void) => {
      const dejar = viewerId ? colaDeGuardadoPara(viewerId).suscribir(avisar) : undefined
      window.addEventListener('storage', avisar)
      return () => {
        dejar?.()
        window.removeEventListener('storage', avisar)
      }
    },
    [viewerId],
  )
  const leer = () => {
    if (!viewerId) return null
    try {
      return listarPendientes(window.localStorage, viewerId)
        .map((p) => Number(p.cuerpo.assignmentId))
        .filter(Boolean)
        .join(',')
    } catch {
      return ''
    }
  }
  const ids = useSyncExternalStore(suscribir, leer, () => null)
  return ids === null ? null : new Set(ids.split(',').map(Number))
}
