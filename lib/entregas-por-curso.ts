/**
 * EQD7.2 · Cuántos entregaron una tarea en cada curso y el promedio, con las cuentas de la página del curso
 * (app/api/teacher/classrooms/[id]/report): entregas y «de N» salen de `entregasPorTarea`; el promedio es el de la
 * mejor nota calificada de los miembros activos, y un diagnóstico no lo muestra. Sin base de datos.
 */

import { cantidadDeDestinatarios, esDelGrupo, esDeVarios, type DestinatarioDeAsignacion } from '@/lib/destinatario'
import { entregasPorTarea } from '@/lib/tareas-por-alumno'

export interface EntregasDelCurso {
  entregaron: number
  de: number
  promedio: number | null
  /** Respuestas que todavía pueden cambiar una nota, como al lado del promedio en la tarjeta. */
  porCorregir?: number
  /** Nadie la recibe: el texto de la tarjeta que corresponde. `seFueron` y `nadie` dependen de si el curso tiene alumnos. */
  sinDestinatarios?: 'elAlumnoNoEsta' | 'losAlumnosNoEstan' | 'seFueron' | 'nadie'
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
  notas: { assignmentId: number; userId: string; mejor: number | null; porCorregir?: number }[]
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
  const alumnos = miembros.filter((m) => m.userId !== docenteId)
  const contar = (conCierre: boolean) =>
    new Map(
      entregasPorTarea({
        tareas: [...vigentes.values()].map((a) => ({ id: a.id, titulo: '', classroomId: a.classroomId, destinatario: a.destinatario, venceEl: conCierre ? a.venceEl : null })),
        miembros: alumnos,
        entregas: notas,
        invitados,
        conLasDeCero: true,
      }).map((c) => [c.id, c]),
    )
  const porTarea = contar(true)
  // Sin mirar el cierre: si ahí hay alguien, quienes faltan en la cuenta llegaron tarde.
  const sinMirarElCierre = contar(false)
  const activos = new Set(miembros.map((m) => `${m.classroomId}|${m.userId}`))
  const salida = new Map<string, EntregasDelCurso>()
  for (const [clave, a] of vigentes) {
    const cuenta = porTarea.get(a.id)
    const deActivos = a.diagnostico ? [] : notas.filter((n) => n.assignmentId === a.id && activos.has(`${a.classroomId}|${n.userId}`))
    const suyas = deActivos.flatMap((n) => (n.mejor === null ? [] : [n.mejor]))
    const porCorregir = deActivos.filter((n) => n.userId !== docenteId).reduce((t, n) => t + (n.porCorregir ?? 0), 0)

    const delCurso = alumnos.filter((m) => m.classroomId === a.classroomId).map((m) => m.userId)
    const d = a.destinatario
    const yaNoEstan = d.soloUserId !== null ? !delCurso.includes(d.soloUserId) : !esDelGrupo(d) && cantidadDeDestinatarios(d, delCurso) === 0
    const elegidos = esDeVarios(d) ? (d.lista ? d.lista.userIds.length + d.lista.invitacionIds.length : 0) : 1
    const sinDestinatarios: EntregasDelCurso['sinDestinatarios'] = yaNoEstan
      ? esDeVarios(d) && elegidos !== 1 ? 'losAlumnosNoEstan' : 'elAlumnoNoEsta'
      : (sinMirarElCierre.get(a.id)?.de ?? 0) === 0
        ? !esDelGrupo(d) && delCurso.length > 0 ? 'seFueron' : 'nadie'
        : undefined
    salida.set(clave, {
      entregaron: cuenta?.entregaron ?? 0,
      de: cuenta?.de ?? 0,
      promedio: suyas.length > 0 ? suyas.reduce((t, n) => t + n, 0) / suyas.length : null,
      ...(porCorregir > 0 ? { porCorregir } : {}),
      ...(sinDestinatarios ? { sinDestinatarios } : {}),
    })
  }
  return salida
}
