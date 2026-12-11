import { NextResponse } from 'next/server'
import { frenoPorBorrador } from '@/lib/borrador-docente-server'
import { sql } from '@/lib/db'
import { marcarHitoDespues } from '@/lib/hitos-server'
import { getTeacherViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { aulaSinPrograma } from '@/lib/aula-pendiente'
import { MANDAR_A_ALUMNOS, PROGRAMA_PENDIENTE, REVISA_Y_APROBA, TAREA_PARA_VARIOS } from '@/lib/textos'
import { CODIGO_SIN_APROBAR } from '@/lib/revisa-y-aproba'
import { crearTareaParaAlumnos } from '@/lib/destinatarios-server'
import { leerDestinatariosDelPedido, respuestaDelMotivo } from '@/lib/destinatarios-pedido'
import { bloqueoIndividual } from '@/lib/planes-server'
import { CODIGO_CIERRE_ANTES_DE_APERTURA } from '@/lib/classrooms'
import {
  getClassroomAssignments,
  getOwnedClassroom,
  parseOptionalDate,
  parseOptionalPositiveInt,
} from '@/lib/classrooms-server'

export const dynamic = 'force-dynamic'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) {
    return NextResponse.json({ error: 'Solo docentes pueden ver asignaciones' }, { status: 403 })
  }

  const { id } = await params
  const classroomId = Number(id)
  if (!Number.isFinite(classroomId) || classroomId <= 0) {
    return NextResponse.json({ error: 'Id de aula inválido' }, { status: 400 })
  }

  try {
    const classroom = await getOwnedClassroom(classroomId, teacher.id)
    if (!classroom) {
      return NextResponse.json({ error: 'Aula no encontrada' }, { status: 404 })
    }

    return NextResponse.json({ assignments: await getClassroomAssignments(classroomId) })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]/assignments', operation: 'GET' })
    return NextResponse.json(
      { error: 'No se pudieron obtener las asignaciones', details: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    )
  }
}

/**
 * POST — publish a saved cuestionario into the aula.
 *
 * opensAt / dueAt arrive as ISO strings built from the teacher's own browser,
 * so a deadline set as "viernes 23:59" means 23:59 in their timezone. Both
 * dates and maxAttempts are optional: omitting all three publishes a quiz that
 * is available immediately, forever, with unlimited attempts.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) {
    return NextResponse.json({ error: 'Solo docentes pueden asignar cuestionarios' }, { status: 403 })
  }

  const { id } = await params
  const classroomId = Number(id)
  if (!Number.isFinite(classroomId) || classroomId <= 0) {
    return NextResponse.json({ error: 'Id de aula inválido' }, { status: 400 })
  }

  try {
    const classroom = await getOwnedClassroom(classroomId, teacher.id)
    if (!classroom) {
      return NextResponse.json({ error: 'Aula no encontrada' }, { status: 404 })
    }

    // AE3: el aula de una materia sin programa todavía no recibe tareas.
    const programa = (await sql`SELECT subject_name, units FROM teacher_programs WHERE id = ${classroom.teacher_program_id} LIMIT 1`) as {
      subject_name: string | null
      units: unknown
    }[]
    if (programa[0] && aulaSinPrograma(programa[0].units)) {
      return NextResponse.json(
        { error: programa[0].subject_name ? PROGRAMA_PENDIENTE.bloqueo.mandar(programa[0].subject_name) : PROGRAMA_PENDIENTE.bloqueo.sinNombre },
        { status: 400 },
      )
    }

    const body = await req.json().catch(() => null)
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Pedido inválido' }, { status: 400 })
    }
    const teacherQuizId = Number(body?.teacherQuizId)

    if (!Number.isFinite(teacherQuizId) || teacherQuizId <= 0) {
      return NextResponse.json({ error: 'Cuestionario inválido' }, { status: 400 })
    }

    // AS2: `destinatarios` opcional. Si viene, la tarea es sólo para esos alumnos.
    const destinatarios = leerDestinatariosDelPedido(body?.destinatarios)
    if (!destinatarios.ok) {
      return NextResponse.json(
        {
          error:
            destinatarios.motivo === 'vacio'
              ? MANDAR_A_ALUMNOS.errores.sinDestinatarios
              : MANDAR_A_ALUMNOS.errores.destinatariosInvalidos,
        },
        { status: 400 },
      )
    }

    const quizRows = await sql`
      SELECT id, teacher_program_id, status
      FROM teacher_quizzes
      WHERE id = ${teacherQuizId} AND user_id = ${teacher.id}
      LIMIT 1
    `

    if (quizRows.length === 0) {
      return NextResponse.json({ error: 'El cuestionario no pertenece a este docente' }, { status: 403 })
    }

    // AM5: un borrador no se asigna: primero «Listo: guardar».
    const freno = await frenoPorBorrador(teacherQuizId, teacher.id)
    if (freno) return freno

    // LS229c · AC2 también del lado del servidor: una tarea sin aprobar no se manda (la pantalla ya la frena; esto es para el
    // diálogo viejo y para quien llame a la API directo). Nada la pasa a «saved» al asignar: se aprueba en «Revisá y aprobá».
    if (quizRows[0].status === 'pending_share') {
      return NextResponse.json({ error: REVISA_Y_APROBA.noSeManda, codigo: CODIGO_SIN_APROBAR }, { status: 409 })
    }

    // An aula hands out one subject; assigning a quiz from a different program
    // would show students topics that aren't in their temario.
    if (Number(quizRows[0].teacher_program_id) !== Number(classroom.teacher_program_id)) {
      return NextResponse.json(
        { error: 'El cuestionario es de otra materia. Asigná uno de la materia del aula.' },
        { status: 400 }
      )
    }

    const opensAt = parseOptionalDate(body?.opensAt)
    const dueAt = parseOptionalDate(body?.dueAt)
    const maxAttempts = parseOptionalPositiveInt(body?.maxAttempts)

    if (opensAt === undefined && body?.opensAt !== undefined) {
      return NextResponse.json({ error: 'La fecha de apertura no es válida' }, { status: 400 })
    }
    if (dueAt === undefined && body?.dueAt !== undefined) {
      return NextResponse.json({ error: 'La fecha límite no es válida' }, { status: 400 })
    }
    if (maxAttempts === undefined && body?.maxAttempts !== undefined) {
      return NextResponse.json({ error: 'El máximo de intentos debe ser un número mayor a 0' }, { status: 400 })
    }

    if (opensAt && dueAt && opensAt >= dueAt) {
      return NextResponse.json({ error: 'La fecha límite tiene que ser posterior a la de apertura', codigo: CODIGO_CIERRE_ANTES_DE_APERTURA }, { status: 400 })
    }

    // AS2: mandarla sólo a algunos alumnos. Quién es del grupo y del docente lo valida
    // `crearTareaParaAlumnos`; el plan Aula no manda a alumnos sueltos (402).
    if (destinatarios.alumnos) {
      const bloqueo = await bloqueoIndividual(teacher.id, teacher.email)
      if (bloqueo) return bloqueo
      const creada = await crearTareaParaAlumnos(
        teacher.id,
        classroomId,
        { teacherQuizId, opensAt: opensAt ?? null, dueAt: dueAt ?? null, maxAttempts: maxAttempts ?? null },
        destinatarios.alumnos,
      )
      if (!creada.ok) {
        const { status, error, codigo } = respuestaDelMotivo(creada.motivo)
        return NextResponse.json({ error, ...(codigo ? { codigo } : {}) }, { status })
      }
      return NextResponse.json({
        assignment: { id: creada.assignmentId, classroom_id: classroomId, teacher_quiz_id: teacherQuizId },
        destinatarios: destinatarios.alumnos.length,
        assignments: await getClassroomAssignments(classroomId),
      })
    }

    // AD3a: si ese cuestionario ya se mandó a algunos alumnos, mandarlo «al grupo» no
    // lo abre a todos (el upsert no toca la marca): se pide retirarla primero.
    const previa = (await sql`
      SELECT to_jsonb(a) ->> 'para_varios' AS para_varios
      FROM classroom_assignments a
      WHERE a.classroom_id = ${classroomId} AND a.teacher_quiz_id = ${teacherQuizId}
      LIMIT 1
    `) as { para_varios: string | null }[]
    if (previa[0]?.para_varios === 'true') {
      return NextResponse.json({ error: TAREA_PARA_VARIOS.yaMandada }, { status: 409 })
    }

    const rows = await sql`
      INSERT INTO classroom_assignments (classroom_id, teacher_quiz_id, opens_at, due_at, max_attempts, created_at, updated_at)
      VALUES (
        ${classroomId},
        ${teacherQuizId},
        ${opensAt ?? null},
        ${dueAt ?? null},
        ${maxAttempts ?? null},
        NOW(),
        NOW()
      )
      ON CONFLICT (classroom_id, teacher_quiz_id) DO UPDATE
        SET opens_at = EXCLUDED.opens_at,
            due_at = EXCLUDED.due_at,
            max_attempts = EXCLUDED.max_attempts,
            updated_at = NOW()
      RETURNING id, classroom_id, teacher_quiz_id, opens_at, due_at, max_attempts, created_at
    `

    marcarHitoDespues(teacher.id, 'primera_tarea', { deGrupo: classroomId }) // AW1

    return NextResponse.json({ assignment: rows[0], assignments: await getClassroomAssignments(classroomId) })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]/assignments', operation: 'POST' })
    return NextResponse.json(
      { error: 'No se pudo asignar el cuestionario', details: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    )
  }
}
