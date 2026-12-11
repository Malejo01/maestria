import { NextResponse } from 'next/server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { sql } from '@/lib/db'
import { getViewer } from '@/lib/auth-session'
import { ASSIGNMENT_STATE_LABEL, assignmentState, canStartAssignment } from '@/lib/classrooms'
import { captureRouteFailure } from '@/lib/observability'
import { destinatarioDeFila, visibleParaAlumno } from '@/lib/destinatario'
import { conDestinatarios } from '@/lib/destinatarios-server'
import { preguntasGuardadas } from '@/lib/tarea-alumno-server'
import { tieneLa063 } from '@/lib/pistas-en-tareas-server'
import { preguntasParaElAlumno } from '@/lib/pregunta-alumno'
import { temasConNombre } from '@/lib/tarea-docente'

export const dynamic = 'force-dynamic'

/**
 * GET /api/student/assignments/[id]
 *
 * Hands the student the questions of an assigned cuestionario — but only if
 * they belong to the aula and the assignment is actually open for them. This
 * is the authoritative check: the list endpoint computes the same state for
 * display, but a student could always call this URL directly.
 *
 * AL0: las preguntas salen SIN la respuesta correcta (lib/pregunta-alumno.ts).
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer()
  if (!viewer) {
    return NextResponse.json({ error: 'Entrá al aula con tu código para resolver el cuestionario.' }, { status: 401 })
  }

  const { id } = await params
  const assignmentId = Number(id)
  if (!esIdDeLaBase(assignmentId)) {
    return NextResponse.json({ error: 'Asignación inválida' }, { status: 400 })
  }

  try {
    const rows = (await sql`
      SELECT a.id,
             a.classroom_id,
             a.opens_at,
             a.due_at,
             a.max_attempts,
             c.status AS classroom_status,
             c.teacher_program_id,
             q.id AS quiz_id,
             q.title,
             q.mode,
             q.question_count,
             q.questions,
             q.selected_topics,
             q.pedagogy_context,
             q.subject_name,
             to_jsonb(a) ->> 'solo_user_id'       AS solo_user_id,
             to_jsonb(a) ->> 'solo_invitacion_id' AS solo_invitacion_id
      FROM classroom_assignments a
      JOIN classrooms c ON c.id = a.classroom_id
      JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
      JOIN classroom_members m ON m.classroom_id = c.id AND m.user_id = ${viewer.id} AND m.status = 'active'
      WHERE a.id = ${assignmentId}
      LIMIT 1
    `) as Record<string, any>[] // eslint-disable-line @typescript-eslint/no-explicit-any -- la fila SQL llega sin tipo y se lee campo por campo; tiparla obliga a reescribir su consumo

    if (rows.length === 0) {
      return NextResponse.json({ error: 'No encontramos ese cuestionario en tus aulas.' }, { status: 404 })
    }

    // AD3a: si la tarea es para varios, su lista (sin la 052 no cambia nada).
    const [row] = await conDestinatarios([rows[0]])

    // L0: una asignación individual de otra persona no se abre, aunque el
    // alumno sea del mismo grupo y tenga el id.
    if (!visibleParaAlumno(destinatarioDeFila(row), viewer.id)) {
      return NextResponse.json({ error: 'Este cuestionario es para otro alumno.' }, { status: 403 })
    }

    const attemptRows = (await sql`
      SELECT COUNT(*)::int AS attempts_used
      FROM quiz_attempts
      WHERE assignment_id = ${assignmentId} AND user_id = ${viewer.id}
    `) as { attempts_used: number }[]

    const attemptsUsed = Number(attemptRows[0]?.attempts_used ?? 0)

    const window = {
      opensAt: row.opens_at ? new Date(row.opens_at).toISOString() : null,
      dueAt: row.due_at ? new Date(row.due_at).toISOString() : null,
      maxAttempts: row.max_attempts === null ? null : Number(row.max_attempts),
    }

    const state = assignmentState(window, attemptsUsed, new Date(), row.classroom_status)

    if (!canStartAssignment(state)) {
      return NextResponse.json(
        { error: ASSIGNMENT_STATE_LABEL[state], state, attemptsUsed, ...window },
        { status: 403 }
      )
    }

    const tipo = await tipoDeCuestionario(Number(row.quiz_id))

    return NextResponse.json({
      assignment: {
        id: Number(row.id),
        // M1/M6: el cuestionario del docente (clave del borrador, contexto del reporte).
        quizId: Number(row.quiz_id),
        // J5: un diagnóstico se rinde sin devolución hasta el final.
        tipo,
        // AS3: si la tarea puede dar pistas (la 063 corrió). Sin ella, el botón no aparece.
        pistasEnTareas: await tieneLa063(),
        classroomId: Number(row.classroom_id),
        teacherProgramId: Number(row.teacher_program_id),
        title: row.title,
        subjectName: row.subject_name,
        mode: row.mode,
        questionCount: Number(row.question_count),
        // AL0: sin la respuesta correcta ni la explicación; eso vuelve al corregir (POST .../corregir).
        questions: preguntasParaElAlumno(preguntasGuardadas(row.questions)),
        selectedTopics: temasConNombre(row.selected_topics),
        pedagogyContext: row.pedagogy_context ?? undefined,
        attemptsUsed,
        ...window,
        state,
      },
    })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/student/assignments/[id]', operation: 'GET' })
    return NextResponse.json(
      { error: 'No se pudo abrir el cuestionario', details: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    )
  }
}

/**
 * J5: el tipo del cuestionario ('tarea' o 'diagnostico'). Va en su propia
 * consulta, no en la de arriba, para que esta ruta —la que usan los alumnos
 * para rendir— no dependa de la 027: sin la columna, todo es 'tarea'.
 */
async function tipoDeCuestionario(quizId: number): Promise<'tarea' | 'diagnostico'> {
  try {
    const filas = (await sql`SELECT tipo FROM teacher_quizzes WHERE id = ${quizId} LIMIT 1`) as { tipo?: string }[]
    return filas[0]?.tipo === 'diagnostico' ? 'diagnostico' : 'tarea'
  } catch (error) {
    if ((error as { code?: string })?.code !== '42703') {
      captureRouteFailure(error, { endpoint: '/api/student/assignments/[id]', operation: 'tipo' })
    }
    return 'tarea'
  }
}
