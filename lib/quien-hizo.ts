/**
 * EQB1.2 · «Quién hizo» de una tarea, puro: a dónde lleva «Ver quién la hizo» desde Mis tareas, qué tarea abre la URL
 * de la pestaña Tareas del grupo y cuál de los vacíos corresponde.
 */
import type { MandadaA } from '@/lib/tarea-docente'

/** La pestaña Tareas del primer grupo al que se mandó, con la tarea guardada pedida (`tareaDe`); null si no se sabe a dónde se mandó. */
export function hrefDeQuienHizo(mandadas: MandadaA[] | undefined, quizId: number): string | null {
  const primera = mandadas?.[0]
  if (!primera) return null
  return `/teacher/grupos/${primera.classroomId}?pesta%C3%B1a=tareas&tareaDe=${quizId}`
}

/** La asignación que pide la URL: `tarea` es el id de la asignación; `tareaDe`, el de la tarea guardada. */
export function tareaDeLaUrl<T extends { id: number; teacherQuizId?: number | null }>(tareas: readonly T[], consulta: URLSearchParams | null): T | null {
  const asignacion = Number(consulta?.get('tarea') ?? 0)
  if (asignacion > 0) return tareas.find((t) => t.id === asignacion) ?? null
  const guardada = Number(consulta?.get('tareaDe') ?? 0)
  // Dos envíos de la misma tarea al mismo grupo: gana el más nuevo (el de mayor id).
  if (guardada > 0) return tareas.filter((t) => t.teacherQuizId === guardada).reduce<T | null>((mejor, t) => (mejor === null || t.id > mejor.id ? t : mejor), null)
  return null
}

/** Qué vacío dice la planilla de una tarea: lo que falta es gente que no entró, o no hay nadie. Con alumnos no hay vacío. */
export function vacioDeQuienHizo({ alumnos, invitados }: { alumnos: number; invitados: number }): 'sinEntrar' | 'ninguno' | null {
  if (alumnos > 0) return null
  return invitados > 0 ? 'sinEntrar' : 'ninguno'
}

/** EQD7.2 · Una tarea mandada a varios cursos: uno por curso (vale el envío más nuevo, que viene primero) con su enlace. */
export function cursosMandados<M extends MandadaA>(mandadas: M[] | undefined, quizId: number): (M & { href: string })[] {
  const vistos = new Set<number>()
  const cursos: (M & { href: string })[] = []
  for (const m of mandadas ?? []) {
    if (vistos.has(m.classroomId)) continue
    vistos.add(m.classroomId)
    cursos.push({ ...m, href: `/teacher/grupos/${m.classroomId}?pesta%C3%B1a=tareas&tareaDe=${quizId}` })
  }
  return cursos
}
