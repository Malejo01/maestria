/**
 * CE1 · Cuántas tareas le tocaban a cada alumno y cuántas entregó. Puro: lo lee lib/esta-semana-server.ts.
 * El denominador de cada alumno cuenta solo las tareas que le asignaron (del grupo entero, o a él entre los
 * destinatarios): la misma regla que la pestaña del grupo (`visibleParaAlumno`).
 */

import { visibleParaAlumno, type DestinatarioDeAsignacion } from '@/lib/destinatario'

export interface TareaConDestinatario {
  id: number
  classroomId: number
  destinatario: DestinatarioDeAsignacion
}

export interface TareasDeUnAlumno {
  asignadas: number
  entregadas: number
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
