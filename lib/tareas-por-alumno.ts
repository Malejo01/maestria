/**
 * CE1 · Cuántas tareas le tocaban a cada alumno y cuántas entregó. Puro: lo lee lib/esta-semana-server.ts.
 * El denominador de cada alumno cuenta solo las tareas que le asignaron (del grupo entero, o a él entre los
 * destinatarios): la misma regla que la pestaña del grupo (`visibleParaAlumno`).
 */

import { cantidadDeDestinatarios, esDelGrupo, visibleParaAlumno, type DestinatarioDeAsignacion } from '@/lib/destinatario'

export interface TareaConDestinatario {
  id: number
  classroomId: number
  destinatario: DestinatarioDeAsignacion
}

export interface TareasDeUnAlumno {
  asignadas: number
  entregadas: number
}

/** EQB4.1 · Una tarea de la semana: cuántos de los que la tenían asignada la entregaron. */
export interface EntregasDeUnaTarea {
  id: number
  titulo: string
  entregaron: number
  de: number
  /** EQB9.5c · El grupo de la tarea (para que «Ver quién entregó» abra el grupo y la tarea que nombra la frase). */
  grupoId?: number
  /** EQB9.5b · La tarea ya cerró (su plazo pasó), según el reloj del servidor al leerla. Ausente: no se sabe (se trata como abierta). */
  cerrada?: boolean
}

/**
 * EQB4.1 · Por tarea, «entregaron de»: cada cifra dice de qué tarea es y sobre cuántos. Sin lecturas nuevas
 * (son las mismas tareas, miembros y entregas de `contarTareasPorAlumno`). Las tareas sin ninguna entrega no aparecen.
 */
export function entregasPorTarea(datos: {
  tareas: readonly (TareaConDestinatario & { titulo: string; cerrada?: boolean })[]
  miembros: readonly { classroomId: number; userId: string }[]
  entregas: readonly { assignmentId: number; userId: string }[]
  /** EQB39.1 · Las invitaciones sin usar de cada grupo: también se les mandó (como en el informe del grupo). */
  invitados?: readonly { classroomId: number; id: number }[]
}): EntregasDeUnaTarea[] {
  const entregadas = new Set(datos.entregas.map((e) => `${e.assignmentId}|${e.userId}`))
  return datos.tareas
    .map((tarea) => {
      const destinatarios = datos.miembros.filter((m) => m.classroomId === tarea.classroomId && visibleParaAlumno(tarea.destinatario, m.userId))
      const { destinatario } = tarea
      // EQB40.2 · N es el del informe del grupo: del grupo, los miembros y las invitaciones sin usar; para elegidos,
      // `cantidadDeDestinatarios` (toda invitación de la lista cuenta, también la que no figura «sin usar»).
      const delCurso = datos.miembros.filter((m) => m.classroomId === tarea.classroomId).map((m) => m.userId)
      const de = esDelGrupo(destinatario)
        ? destinatarios.length + (datos.invitados ?? []).filter((i) => i.classroomId === tarea.classroomId).length
        : cantidadDeDestinatarios(destinatario, delCurso)
      return {
        id: tarea.id,
        titulo: tarea.titulo,
        grupoId: tarea.classroomId,
        ...(tarea.cerrada === undefined ? {} : { cerrada: tarea.cerrada }),
        entregaron: destinatarios.filter((m) => entregadas.has(`${tarea.id}|${m.userId}`)).length,
        de,
      }
    })
    .filter((t) => t.entregaron > 0)
    .sort((a, b) => a.id - b.id)
}

export function contarTareasPorAlumno(datos: {
  tareas: readonly TareaConDestinatario[]
  miembros: readonly { classroomId: number; userId: string }[]
  entregas: readonly { assignmentId: number; userId: string }[]
}): Map<string, TareasDeUnAlumno> {
  const entregadas = new Set(datos.entregas.map((e) => `${e.assignmentId}|${e.userId}`))
  const asignadasA = new Map<string, Set<number>>()
  for (const miembro of datos.miembros) {
    for (const tarea of datos.tareas) {
      if (tarea.classroomId !== miembro.classroomId || !visibleParaAlumno(tarea.destinatario, miembro.userId)) continue
      const lista = asignadasA.get(miembro.userId) ?? new Set<number>()
      lista.add(tarea.id)
      asignadasA.set(miembro.userId, lista)
    }
  }
  return new Map(
    [...asignadasA].map(([userId, ids]) => [
      userId,
      { asignadas: ids.size, entregadas: [...ids].filter((id) => entregadas.has(`${id}|${userId}`)).length },
    ]),
  )
}
