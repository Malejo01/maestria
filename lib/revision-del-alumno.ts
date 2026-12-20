/**
 * CE5 · El seguimiento lleva a la acción. Lo puro: a dónde lleva «Ver quién», cómo se pide la revisión de UN alumno
 * en UNA tarea (la pantalla de correcciones, filtrada) y cuántos nombres de «Quién falta» se ven sin desplegar.
 */

import { idDeTextoDeConsulta, idPositivoDeConsulta } from '@/lib/id-valido'
import { rutaDePestana } from '@/lib/grupo-del-docente'

/** A la revisión que ya existe (respuestas a mirar), con el alumno y la tarea (`classroom_assignments.id`). */
export function urlDeRevisionDelAlumno(alumnoId: string, asignacionId: number): string {
  return `/teacher/correcciones?alumno=${encodeURIComponent(alumnoId)}&tarea=${asignacionId}`
}

export interface FiltroDeRevision {
  alumnoId: string
  asignacionId: number
}

/** Lo que llega por la URL. Solo vale con los dos y bien escritos; si no, se ve todo como siempre. */
export function filtroDeRevision(consulta: { alumno?: unknown; tarea?: unknown }): FiltroDeRevision | null {
  const alumnoId = idDeTextoDeConsulta(consulta.alumno)
  const asignacionId = idPositivoDeConsulta(consulta.tarea)
  return alumnoId !== null && asignacionId !== null ? { alumnoId, asignacionId } : null
}

export function filtrarPorIntentos<T extends { intentoId: number }>(cosas: readonly T[], intentos: ReadonlySet<number>): T[] {
  return cosas.filter((c) => intentos.has(c.intentoId))
}

/** «Ver quién» (en «Hoy»): el grupo, en la pestaña de tareas, con la tarea abierta (su planilla dice quién entregó). */
export function urlDeVerQuien(grupoId: number, asignacionId: number | null): string {
  return rutaDePestana(grupoId, 'tareas', asignacionId === null ? undefined : new URLSearchParams({ tarea: String(asignacionId) }))
}

/**
 * A dónde lleva «Ver quién» según lo entregado esta semana (pares grupo-tarea, sin repetir o con repetidos):
 * una sola tarea → su grupo con la tarea abierta; tareas distintas en un solo grupo → ese grupo, en Tareas, sin abrir ninguna;
 * en varios grupos (o nada) → null: no hay un lugar único y queda «Esta semana».
 */
export function destinoDeVerQuien(entregas: readonly { grupoId: number; tareaId: number }[]): { grupoId: number; tareaId: number | null } | null {
  const tareas = new Map(entregas.map((e) => [`${e.grupoId}|${e.tareaId}`, e]))
  const grupos = new Set(entregas.map((e) => e.grupoId))
  if (tareas.size === 1) {
    const [{ grupoId, tareaId }] = [...tareas.values()]
    return { grupoId, tareaId }
  }
  if (grupos.size === 1) return { grupoId: [...grupos][0], tareaId: null }
  return null
}

/** Cuántos nombres de «Quién falta» se ven sin desplegar. */
export const TOPE_DE_NOMBRES_QUE_FALTAN = 3

export function nombresQueFaltan(nombres: readonly string[], tope = TOPE_DE_NOMBRES_QUE_FALTAN): { nombres: string[]; mas: number } {
  return { nombres: nombres.slice(0, tope), mas: Math.max(0, nombres.length - tope) }
}
