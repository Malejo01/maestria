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
export function urlDeVerQuien(grupoId: number, asignacionId: number): string {
  return rutaDePestana(grupoId, 'tareas', new URLSearchParams({ tarea: String(asignacionId) }))
}

/** Cuántos nombres de «Quién falta» se ven sin desplegar. */
export const TOPE_DE_NOMBRES_QUE_FALTAN = 3

export function nombresQueFaltan(nombres: readonly string[], tope = TOPE_DE_NOMBRES_QUE_FALTAN): { nombres: string[]; mas: number } {
  return { nombres: nombres.slice(0, tope), mas: Math.max(0, nombres.length - tope) }
}
