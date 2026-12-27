import { NextResponse } from 'next/server'
import { nombresDelTemario, temaVisible } from '@/lib/tema-en-temario'
import { SIN_TEMA } from '@/lib/textos'
import { sql } from '@/lib/db'
import { getTeacherViewer } from '@/lib/auth-session'
import { getOwnedClassroom } from '@/lib/classrooms-server'
import { captureRouteFailure } from '@/lib/observability'
import { marcarTemaDelAlumno } from '@/lib/a-reforzar-server'
import { practicasExtraDelGrupo } from '@/lib/practica-extra-server'
import { leerErroresDelAlumno } from '@/lib/errores-del-alumno-server'
import { temasAReforzar } from '@/lib/a-reforzar-alumno-server'
import { ERRORES_API } from '@/lib/textos'
import { esIdDeLaBase } from '@/lib/id-valido'

export const dynamic = 'force-dynamic'

/**
 * GET /api/teacher/classrooms/[id]/students/[userId]
 *
 * One student's activity **inside this aula only**. Everything is filtered by
 * classroom_id, so a teacher never sees what the student practised on their
 * own or in another teacher's aula — the roster gives access to this subject,
 * not to the student's whole account.
 */
// AQ5: las columnas que cada consulta selecciona (antes, `Record<string, any>`).
type FilaDeMiembro = { id: number; user_id: string; display_name: string; is_verified: boolean; joined_at: unknown }
type FilaDeIntento = {
  id: number
  subject: string
  mode: string
  score: number | string | null
  ungraded_answers?: number | null
  passed: boolean
  total_questions: number
  correct_answers: number
  attempt_number: number | null
  completed_at: unknown
  assignment_id: number | null
  es_practica_extra: boolean | null
  assignment_title: string | null
}
type FilaDeTema = { topic_name: string; total: number; correct: number }
type FilaDeConsejo = { id: number; topic_name: string; misconception_type: string; resolved: boolean; created_at: unknown }

/** L14-a · El temario de la materia del grupo; si no se puede leer, vacío y los temas quedan como están. */
async function leerTemario(programaId: number): Promise<string[]> {
  try {
    const filas = (await sql`SELECT units FROM teacher_programs WHERE id = ${programaId}`) as { units: unknown }[]
    return filas.flatMap((f) => nombresDelTemario(f.units))
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'api/teacher/classrooms/students', operation: 'temario' })
    return []
  }
}

/** L14-a · Lo que no está en el temario va como «Sin tema», una sola vez. */
function segunElTemario<T extends { topicName: string }>(temas: T[], temario: string[]): T[] {
  const vistos = new Set<string>()
  return temas
    .map((t) => ({ ...t, topicName: temaVisible(t.topicName, temario) }))
    .filter((t) => t.topicName !== SIN_TEMA || (!vistos.has(SIN_TEMA) && Boolean(vistos.add(SIN_TEMA))))
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string; userId: string }> }
) {
  const teacher = await getTeacherViewer()
  if (!teacher) {
    return NextResponse.json({ error: ERRORES_API.soloDocentesSeguimiento }, { status: 403 })
  }

  const { id, userId } = await params
  const classroomId = Number(id)
  const studentId = String(userId ?? '').trim()

  if (!esIdDeLaBase(classroomId) || !studentId) {
    return NextResponse.json({ error: ERRORES_API.revisaLosDatos }, { status: 400 })
  }

  try {
    const classroom = await getOwnedClassroom(classroomId, teacher.id)
    if (!classroom) {
      return NextResponse.json({ error: ERRORES_API.grupoNoEncontrado }, { status: 404 })
    }

    const memberRows = (await sql`
      SELECT id, user_id, display_name, is_verified, joined_at
      FROM classroom_members
      WHERE classroom_id = ${classroomId} AND user_id = ${studentId} AND status = 'active'
      LIMIT 1
    `) as FilaDeMiembro[]

    if (memberRows.length === 0) {
      return NextResponse.json({ error: ERRORES_API.eseAlumnoNoEstaEnEste2 }, { status: 404 })
    }

    const extras = await practicasExtraDelGrupo(classroomId, studentId)
    const [attemptRows, topicRows, tipRows] = await Promise.all([
      sql`
        SELECT att.id,
               att.subject,
               att.mode,
               att.score,
               att.passed,
               att.total_questions,
               att.correct_answers,
               att.ungraded_answers,
               att.attempt_number,
               att.completed_at,
               att.assignment_id,
               (to_jsonb(att) ->> 'practica_extra_id') IS NOT NULL AS es_practica_extra,
               q.title AS assignment_title
        FROM quiz_attempts att
        LEFT JOIN classroom_assignments a ON a.id = att.assignment_id
        LEFT JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
        WHERE att.classroom_id = ${classroomId} AND att.user_id = ${studentId}
        ORDER BY att.completed_at DESC
        LIMIT 50
      `,
      sql`
        SELECT ans.topic_name,
               -- EQB36.1: lo que espera corrección (is_correct nulo) no cuenta como error.
               COUNT(ans.is_correct)::int                  AS total,
               COUNT(*) FILTER (WHERE ans.is_correct)::int AS correct
        FROM quiz_answers ans
        JOIN quiz_attempts att ON att.id = ans.quiz_attempt_id
        WHERE att.classroom_id = ${classroomId} AND att.user_id = ${studentId} AND ans.topic_name <> ''
        GROUP BY ans.topic_name
        HAVING COUNT(ans.is_correct) > 0
      `,
      // Tips the AI wrote for this student, limited to the aula's subject so
      // the teacher sees the reasoning behind the errors in *their* materia.
      // LS279b: solo los que nacieron en ESTA aula (la vista es de un grupo). P7: los temas del navegador no traen tip: van en "A reforzar".
      leerErroresDelAlumno({ userId: studentId, docenteId: teacher.id, materias: [classroom.subject_name], classroomId, soloAbiertos: false, conPista: true, limite: 10 }),
    ])

    const topics = (topicRows as FilaDeTema[])
      .map((row) => {
        const total = Number(row.total)
        const correct = Number(row.correct)
        return {
          topicName: String(row.topic_name),
          total,
          correct,
          accuracy: total > 0 ? correct / total : 0,
        }
      })
      .sort((a, b) => a.accuracy - b.accuracy)

    return NextResponse.json({
      // P7: "A reforzar", con la misma función que Mi progreso del alumno.
      aReforzar: segunElTemario(await temasAReforzar(studentId, classroom.subject_name), await leerTemario(classroom.teacher_program_id)),
      practicasExtra: extras.get(studentId) ?? null,
      student: {
        memberId: Number(memberRows[0].id),
        userId: String(memberRows[0].user_id),
        displayName: String(memberRows[0].display_name),
        isVerified: Boolean(memberRows[0].is_verified),
        joinedAt: memberRows[0].joined_at,
      },
      attempts: (attemptRows as FilaDeIntento[]).map((row) => {
        // EQB36.1b: sin nada calificado, el 0 guardado no es una nota.
        const sinCalificar = Number(row.total_questions) > 0 && Number(row.ungraded_answers ?? 0) >= Number(row.total_questions)
        const porCorregir = sinCalificar || row.assignment_id === null ? 0 : Number(row.ungraded_answers ?? 0)
        return {
        ...(sinCalificar ? { sinCalificar } : {}),
        ...(porCorregir > 0 ? { porCorregir } : {}),
        id: Number(row.id),
        subject: String(row.subject),
        mode: String(row.mode),
        score: sinCalificar || row.score === null ? null : Number(row.score),
        passed: Boolean(row.passed),
        totalQuestions: Number(row.total_questions),
        correctAnswers: Number(row.correct_answers),
        attemptNumber: row.attempt_number === null ? null : Number(row.attempt_number),
        completedAt: row.completed_at,
        assignmentId: row.assignment_id === null ? null : Number(row.assignment_id),
        practicaExtra: Boolean(row.es_practica_extra),
        // Null title = free practice on the aula's temario, not an assignment.
        assignmentTitle: row.assignment_title ?? null,
        }
      }),
      topics,
      tips: (tipRows as FilaDeConsejo[]).map((row) => ({
        id: Number(row.id),
        topicName: String(row.topic_name),
        misconceptionType: String(row.misconception_type),
        resolved: Boolean(row.resolved),
        createdAt: row.created_at,
      })),
    })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]/students/[userId]', operation: 'GET' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosObtenerLaFichaDel },
      { status: 500 }
    )
  }
}

/**
 * PATCH /api/teacher/classrooms/[id]/students/[userId] — O2.
 * `{ misconceptionId, superado: boolean }`: el docente marca un tema "a
 * reforzar" de ese alumno como superado (o lo devuelve). Sólo si el grupo es
 * suyo y el alumno está en él; el tema tiene que ser de ese alumno.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string; userId: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.soloDocentes }, { status: 403 })

  const { id, userId } = await params
  const classroomId = Number(id)
  const studentId = String(userId ?? '').trim()
  const cuerpo = (await req.json().catch(() => null)) as { misconceptionId?: unknown; superado?: unknown } | null
  const misconceptionId = Number(cuerpo?.misconceptionId)
  if (!esIdDeLaBase(classroomId) || !studentId || !esIdDeLaBase(misconceptionId) || typeof cuerpo?.superado !== 'boolean') {
    return NextResponse.json({ error: ERRORES_API.revisaLosDatos }, { status: 400 })
  }

  try {
    const classroom = await getOwnedClassroom(classroomId, teacher.id)
    if (!classroom) return NextResponse.json({ error: ERRORES_API.grupoNoEncontrado }, { status: 404 })
    const miembro = (await sql`
      SELECT 1 FROM classroom_members
      WHERE classroom_id = ${classroomId} AND user_id = ${studentId} AND status = 'active'
      LIMIT 1
    `) as unknown[]
    if (miembro.length === 0) return NextResponse.json({ error: ERRORES_API.eseAlumnoNoEstaEnEste2 }, { status: 404 })

    const ok = await marcarTemaDelAlumno(studentId, misconceptionId, cuerpo.superado, teacher.id, String(classroom.subject_name ?? ''))
    if (!ok) return NextResponse.json({ error: ERRORES_API.eseTemaNoEsDeEste }, { status: 404 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]/students/[userId]', operation: 'PATCH' })
    return NextResponse.json({ error: ERRORES_API.noPudimosGuardarElCambio }, { status: 500 })
  }
}
