/**
 * LS5 · «Hoy» avisa que hay alumnos rindiendo. Puro: de los latidos recientes
 * de todos los grupos del docente, cuántos alumnos están rindiendo ahora y a
 * dónde lleva «Ver en vivo». La consulta está en lib/rindiendo-ahora-server.ts.
 */
import { MINUTOS_SIN_LATIDO } from '@/lib/en-vivo'

export interface LatidoReciente {
  classroomId: number
  assignmentId: number
  userId: string
  /** ISO del último latido del alumno en esa tarea. */
  ultimaActividad: string
}

export interface RindiendoAhora {
  alumnos: number
  /** La vista en vivo de la tarea (o del grupo, si hay varias tareas) donde más gente rinde. */
  href: string
}

/** El mismo criterio que la pastilla de AO7: sin latido hace más de MINUTOS_SIN_LATIDO, ya no rinde. */
export function resumirRindiendo(latidos: readonly LatidoReciente[], ahora: number): RindiendoAhora | null {
  const vivos = latidos.filter((l) => {
    const t = new Date(l.ultimaActividad).getTime()
    return Number.isFinite(t) && ahora - t <= MINUTOS_SIN_LATIDO * 60_000
  })
  if (vivos.length === 0) return null

  const alumnos = new Set(vivos.map((l) => l.userId)).size
  const porTarea = new Map<number, { classroomId: number; users: Set<string>; ultima: number }>()
  for (const l of vivos) {
    const actual = porTarea.get(l.assignmentId) ?? { classroomId: l.classroomId, users: new Set<string>(), ultima: 0 }
    actual.users.add(l.userId)
    actual.ultima = Math.max(actual.ultima, new Date(l.ultimaActividad).getTime())
    porTarea.set(l.assignmentId, actual)
  }
  // La tarea con más alumnos; a igualdad, la de latido más reciente.
  const [tareaId, destino] = [...porTarea].sort((a, b) => b[1].users.size - a[1].users.size || b[1].ultima - a[1].ultima)[0]
  return { alumnos, href: `/teacher/grupos/${destino.classroomId}?pesta%C3%B1a=tareas&tarea=${tareaId}` }
}
