import { sql } from '@/lib/db'
import { ASSIGNMENT_STATE_LABEL, assignmentState, canStartAssignment } from '@/lib/classrooms'
import { destinatarioDeFila, visibleParaAlumno } from '@/lib/destinatario'
import { conDestinatarios } from '@/lib/destinatarios-server'
import { conIntentosDeMasSiHaceFalta } from '@/lib/intentos-de-mas-server'
import { conIdsUnicos } from '@/lib/ids-de-preguntas'
import { normalizeQuestions } from '@/lib/normalize-questions'
import type { Question } from '@/lib/types'

/**
 * AL0 · Las preguntas de una tarea tal como están en la base (con las
 * respuestas correctas). Sólo para el servidor: al alumno le llega
 * `preguntaParaElAlumno` de cada una. Datos de antes de la 013 (sin `type`) se
 * normalizan acá, igual que antes lo hacía el navegador.
 * EQB16.1: los ids repetidos se separan acá, así el alumno y quien corrige ven los mismos.
 */
export function preguntasGuardadas(crudas: unknown): Question[] {
  return Array.isArray(crudas) ? conIdsUnicos(normalizeQuestions(crudas as Question[])) : []
}

/** Las preguntas completas de una tarea; `[]` si no se encuentran. */
export async function preguntasDeLaTarea(assignmentId: number): Promise<Question[]> {
  const filas = (await sql`
    SELECT q.questions
    FROM classroom_assignments a
    JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
    WHERE a.id = ${assignmentId}
    LIMIT 1
  `) as { questions: unknown }[]
  return preguntasGuardadas(filas[0]?.questions)
}

export type TareaAbierta =
  | { ok: false; status: 401 | 403 | 404 | 409; error: string }
  | { ok: true; preguntas: Question[]; tipo: 'tarea' | 'diagnostico'; classroomId: number; intentosUsados: number }

/**
 * ¿Puede este alumno rendir esta tarea ahora? Es la misma comprobación que
 * hace el GET que entrega la tarea (pertenece al aula, la tarea es para él,
 * la ventana está abierta y le quedan intentos), y devuelve las preguntas
 * completas. La usa la corrección pregunta por pregunta.
 */
export async function abrirTareaParaCorregir(userId: string, assignmentId: number): Promise<TareaAbierta> {
  const filas = (await sql`
    SELECT a.id,
           a.classroom_id,
           a.opens_at,
           a.due_at,
           a.max_attempts,
           c.status AS classroom_status,
           q.questions,
           to_jsonb(q) ->> 'tipo'               AS tipo,
           to_jsonb(a) ->> 'solo_user_id'       AS solo_user_id,
           to_jsonb(a) ->> 'solo_invitacion_id' AS solo_invitacion_id,
           -- LS313b: los intentos del alumno en esta tarea, en la misma consulta (antes eran una aparte).
           (SELECT COUNT(*)::int FROM quiz_attempts qa WHERE qa.assignment_id = a.id AND qa.user_id = ${userId}) AS intentos_usados
    FROM classroom_assignments a
    JOIN classrooms c ON c.id = a.classroom_id
    JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
    JOIN classroom_members m ON m.classroom_id = c.id AND m.user_id = ${userId} AND m.status = 'active'
    WHERE a.id = ${assignmentId}
    LIMIT 1
  `) as Record<string, any>[] // eslint-disable-line @typescript-eslint/no-explicit-any -- la fila SQL llega sin tipo y se lee campo por campo; tiparla obliga a reescribir su consumo

  if (filas.length === 0) return { ok: false, status: 404, error: 'No encontramos ese cuestionario en tus aulas.' }

  const [leida] = await conDestinatarios([filas[0]])
  const fila = await conIntentosDeMasSiHaceFalta(leida, userId, Number(leida.intentos_usados ?? 0))
  if (!visibleParaAlumno(destinatarioDeFila(fila), userId)) {
    return { ok: false, status: 403, error: 'Este cuestionario es para otro alumno.' }
  }

  const intentosUsados = Number(fila.intentos_usados ?? 0)
  const state = assignmentState(
    {
      opensAt: fila.opens_at ? new Date(fila.opens_at).toISOString() : null,
      dueAt: fila.due_at ? new Date(fila.due_at).toISOString() : null,
      maxAttempts: fila.max_attempts === null ? null : Number(fila.max_attempts),
    },
    intentosUsados,
    new Date(),
    fila.classroom_status,
  )
  if (!canStartAssignment(state)) return { ok: false, status: 403, error: ASSIGNMENT_STATE_LABEL[state] }

  return {
    ok: true,
    preguntas: preguntasGuardadas(fila.questions),
    tipo: fila.tipo === 'diagnostico' ? 'diagnostico' : 'tarea',
    classroomId: Number(fila.classroom_id),
    intentosUsados,
  }
}
