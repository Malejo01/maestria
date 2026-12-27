'use client'

import { useCallback, useState } from 'react'
import { pedirJson } from '@/lib/pedir-json'
import type { OrigenDelTema } from '@/lib/origen-del-tema'
import { sigueVigente, useCargaInicial, type Vigencia } from '@/lib/use-carga-inicial'

/**
 * M3: el seguimiento de UN grupo, como lo devuelve
 * GET /api/teacher/classrooms/[id]/report. Salió de components/teacher-classrooms.tsx
 * (la vista vieja de un aula), que ya no existe: todo vive en la página del
 * grupo (`/teacher/grupos/[id]`).
 */

export interface TemaFlojo {
  topicName: string
  correct: number
  total: number
  accuracy: number
}

export interface AlumnoDelInforme {
  memberId: number
  userId: string
  displayName: string
  isVerified: boolean
  joinedAt: string
  attemptCount: number
  averageScore: number | null
  bestScore: number | null
  passedCount: number
  /** AK3 · Tareas distintas que hizo (sin diagnósticos) y ejercicios de práctica (sin tarea): la nota es sólo de las tareas. */
  tareasHechas?: number
  ejerciciosPractica?: number
  lastAttemptAt: string | null
  weakTopics: TemaFlojo[]
  /** P4: las prácticas extra de las tareas del grupo, aparte del promedio. */
  practicasExtra?: { cantidad: number; promedio: number | null } | null
  /** EQB4.2 · La mejor nota del alumno en cada tarea, por id de la tarea del grupo. */
  notasPorTarea?: Record<string, number | null>
  /** EQB33.3b · Los mismos datos contando las tareas mandadas a alumnos sueltos o elegidos. */
  /** EQB39.2 · Por id de tarea, cuántas respuestas suyas faltan corregir (solo las que tienen). */
  porCorregirPorTarea?: Record<string, number>
  conSueltas?: Pick<AlumnoDelInforme, 'tareasHechas' | 'averageScore' | 'bestScore' | 'passedCount' | 'attemptCount' | 'lastAttemptAt'>
}

export interface TemaDelGrupo extends TemaFlojo {
  studentCount: number
  /** AO3: de dónde sale (tareas y práctica, con fechas). */
  origen?: OrigenDelTema | null
}

export interface TareaDelInforme {
  id: number
  /** W2: el cuestionario de la tarea. */
  teacherQuizId?: number
  title: string
  questionCount: number
  /** AF1: 'diagnostico' se cierra desde su pestaña, no con «Cerrar tarea». */
  tipo?: string
  opensAt: string | null
  dueAt: string | null
  maxAttempts: number | null
  submittedCount: number
  pendingCount: number
  /** EQC8.2 · Entraron después del vencimiento y no la entregaron: no van en `pendingCount`. */
  lateCount?: number
  /** Entre los de `lateCount` hay alguien sumado por nombre que no entró. */
  lateGuests?: boolean
  attemptCount: number
  averageScore: number | null
  /** L0: sólo para un alumno (un diagnóstico individual). No cuenta para el grupo. */
  individual?: boolean
  /** AD3a: para varios alumnos elegidos. */
  deVarios?: boolean
  destinatario?: string | null
  /** EQB36.3c: suelta o de varios cuyos destinatarios ya no están en el grupo. */
  sinDestinatariosActivos?: boolean
  /** EQB40.1: respuestas sin corregir que todavía pueden mover su promedio. */
  porCorregir?: number
  /** EQB38.1: cuántos se eligieron al mandarla (null si es del grupo). */
  destinatariosElegidos?: number | null
}

export interface ResumenDelGrupo {
  studentCount: number
  /** AT3 · Invitados que todavía no entraron (suman al contador de alumnos del grupo). */
  invitedCount?: number
  inactiveCount: number
  totalAttempts: number
  /** AK3 · Nota de tareas del grupo (sin práctica ni diagnósticos). */
  groupAverage: number | null
  tareasEntregadas?: number
  /** EQB33.3 · Con las mandadas a alumnos sueltos: lo que muestra la particular. */
  tareasEntregadasConSueltas?: number
  groupAverageConSueltas?: number | null
  inactiveCountConSueltas?: number
  ejerciciosPractica?: number
  weakTopicCount: number
  weakTopicCountConSueltas?: number
}

export interface InformeDelGrupo {
  students: AlumnoDelInforme[]
  topics: TemaDelGrupo[]
  /** EQB34.3 · Los temas con las tareas sueltas: lo que muestra la particular. */
  topicsConSueltas?: TemaDelGrupo[]
  assignments: TareaDelInforme[]
  summary: ResumenDelGrupo | null
  /** EQB27.3 · Los que todavía no entraron con su link. */
  invitados?: { id: number; nombre: string }[]
}

export function useInformeDelGrupo(grupoId: number) {
  const [informe, setInforme] = useState<InformeDelGrupo | null>(null)
  const [error, setError] = useState<string | null>(null)

  const leer = useCallback(async (v?: Vigencia) => {
    const respuesta = await pedirJson<Partial<InformeDelGrupo>>(`/api/teacher/classrooms/${grupoId}/report`)
    if (!sigueVigente(v)) return
    if ('error' in respuesta) {
      setError(respuesta.error)
      return
    }
    setError(null)
    setInforme({
      students: Array.isArray(respuesta.data.students) ? respuesta.data.students : [],
      topics: Array.isArray(respuesta.data.topics) ? respuesta.data.topics : [],
      topicsConSueltas: Array.isArray(respuesta.data.topicsConSueltas) ? respuesta.data.topicsConSueltas : undefined,
      assignments: Array.isArray(respuesta.data.assignments) ? respuesta.data.assignments : [],
      summary: respuesta.data.summary ?? null,
      invitados: Array.isArray(respuesta.data.invitados) ? respuesta.data.invitados : [],
    })
  }, [grupoId])

  useCargaInicial(leer)

  return { informe, error, leer }
}
