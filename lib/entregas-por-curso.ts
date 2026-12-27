/**
 * EQD7.2 · Cuántos entregaron una tarea en cada curso y el promedio, con las cuentas de la página del curso
 * (app/api/teacher/classrooms/[id]/report): entregas y «de N» salen de `entregasPorTarea`; el promedio es el de la
 * mejor nota calificada de los miembros activos, y un diagnóstico no lo muestra. Sin base de datos.
 */

import type { DestinatarioDeAsignacion } from '@/lib/destinatario'
import { entregasPorTarea } from '@/lib/tareas-por-alumno'

export interface EntregasDelCurso {
  entregaron: number
  de: number
  promedio: number | null
}

export interface AsignacionDelCurso {
  id: number
  classroomId: number
  quizId: number
  venceEl: string | Date | null
  destinatario: DestinatarioDeAsignacion
  diagnostico: boolean
}

export interface DatosDeEntregas {
  asignaciones: AsignacionDelCurso[]
  miembros: { classroomId: number; userId: string; entro: string | Date | null }[]
  /** Una por alumno y tarea, con su mejor nota calificada (nula si todavía no hay). */
  notas: { assignmentId: number; userId: string; mejor: number | null }[]
  invitados: { classroomId: number; id: number; creadaEl: string | Date | null }[]
}

export const claveDeCurso = (quizId: number, classroomId: number): string => `${quizId}|${classroomId}`

export function entregasPorCurso({ asignaciones, miembros, notas, invitados }: DatosDeEntregas, docenteId: string): Map<string, EntregasDelCurso> {
  // Con dos envíos al mismo curso vale el más nuevo, como el enlace a la página del curso.
  const vigentes = new Map<string, AsignacionDelCurso>()
  for (const a of asignaciones) {
    const clave = claveDeCurso(a.quizId, a.classroomId)
    if ((vigentes.get(clave)?.id ?? -1) < a.id) vigentes.set(clave, a)
  }
  const cuentas = entregasPorTarea({
    tareas: [...vigentes.values()].map((a) => ({ id: a.id, titulo: '', classroomId: a.classroomId, destinatario: a.destinatario, venceEl: a.venceEl })),
    miembros: miembros.filter((m) => m.userId !== docenteId),
    entregas: notas,
    invitados,
    conLasDeCero: true,
  })
  const porTarea = new Map(cuentas.map((c) => [c.id, c]))
  const activos = new Set(miembros.map((m) => `${m.classroomId}|${m.userId}`))
  const salida = new Map<string, EntregasDelCurso>()
  for (const [clave, a] of vigentes) {
    const cuenta = porTarea.get(a.id)
    const suyas = a.diagnostico
      ? []
      : notas.flatMap((n) => (n.assignmentId === a.id && n.mejor !== null && activos.has(`${a.classroomId}|${n.userId}`) ? [n.mejor] : []))
    salida.set(clave, {
      entregaron: cuenta?.entregaron ?? 0,
      de: cuenta?.de ?? 0,
      promedio: suyas.length > 0 ? suyas.reduce((t, n) => t + n, 0) / suyas.length : null,
    })
  }
  return salida
}
