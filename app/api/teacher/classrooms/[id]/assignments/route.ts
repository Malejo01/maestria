import { anotarCambioDeFecha } from '@/lib/cambio-de-fecha-server'
import { NextResponse } from 'next/server'
import { frenoPorBorrador } from '@/lib/borrador-docente-server'
import { sql } from '@/lib/db'
import { marcarHitoDespues } from '@/lib/hitos-server'
import { getTeacherViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { aulaSinPrograma } from '@/lib/aula-pendiente'
import { MANDAR_A_ALUMNOS, PROGRAMA_PENDIENTE, REVISA_Y_APROBA, TAREA_PARA_VARIOS, ERRORES_API, FECHA_DE_LA_TAREA } from '@/lib/textos'
import { cierreYaPasado } from '@/lib/fecha-de-cierre'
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
import { leerCuerpoJson, pedidoIlegible } from '@/lib/cuerpo-json'
import { esIdDeLaBase } from '@/lib/id-valido'

export const dynamic = 'force-dynamic'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) {
    return NextResponse.json({ error: ERRORES_API.soloDocentesPuedenVerAsignaciones }, { status: 403 })
  }

  const { id } = await params
  const classroomId = Number(id)
  if (!esIdDeLaBase(classroomId)) {
    return NextResponse.json({ error: ERRORES_API.noReconocemosElGrupoDeLaLista }, { status: 400 })
  }

  try {
    const classroom = await getOwnedClassroom(classroomId, teacher.id)
    if (!classroom) {
      return NextResponse.json({ error: ERRORES_API.grupoNoEncontrado }, { status: 404 })
    }

    return NextResponse.json({ assignments: await getClassroomAssignments(classroomId) })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]/assignments', operation: 'GET' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosObtenerLasAsignacionesProba },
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
    return NextResponse.json({ error: ERRORES_API.soloDocentesPuedenAsignarTareas }, { status: 403 })
  }

  const { id } = await params
  const classroomId = Number(id)
  if (!esIdDeLaBase(classroomId)) {
    return NextResponse.json({ error: ERRORES_API.noReconocemosElGrupoDeLaLista }, { status: 400 })
  }

  try {
    const classroom = await getOwnedClassroom(classroomId, teacher.id)
    if (!classroom) {
      return NextResponse.json({ error: ERRORES_API.grupoNoEncontrado }, { status: 404 })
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

    const body = await leerCuerpoJson(req)
    if (!body) return pedidoIlegible()
    const teacherQuizId = Number(body?.teacherQuizId)

    if (!esIdDeLaBase(teacherQuizId)) {
      return NextResponse.json({ error: ERRORES_API.noReconocemosLaTarea }, { status: 400 })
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
      SELECT id, teacher_program_id, status, to_jsonb(teacher_quizzes) ->> 'tipo' AS tipo
      FROM teacher_quizzes
      WHERE id = ${teacherQuizId} AND user_id = ${teacher.id}
      LIMIT 1
    `

    if (quizRows.length === 0) {
      return NextResponse.json({ error: ERRORES_API.esaTareaNoEsTuya }, { status: 403 })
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
        { error: ERRORES_API.esaTareaEsDeOtraMateria },
        { status: 400 }
      )
    }

    const opensAt = parseOptionalDate(body?.opensAt)
    const dueAt = parseOptionalDate(body?.dueAt)
    const maxAttempts = parseOptionalPositiveInt(body?.maxAttempts)

    if (opensAt === undefined && body?.opensAt !== undefined) {
      return NextResponse.json({ error: ERRORES_API.laFechaDeAperturaNoEs }, { status: 400 })
    }
    if (dueAt === undefined && body?.dueAt !== undefined) {
      return NextResponse.json({ error: ERRORES_API.laFechaLimiteNoEsValida }, { status: 400 })
    }
    if (maxAttempts === undefined && body?.maxAttempts !== undefined) {
      return NextResponse.json({ error: ERRORES_API.elMaximoDeIntentosDebeSer }, { status: 400 })
    }

    if (opensAt && dueAt && opensAt >= dueAt) {
      return NextResponse.json({ error: ERRORES_API.laFechaLimiteTieneQueSer, codigo: CODIGO_CIERRE_ANTES_DE_APERTURA }, { status: 400 })
    }

    // EQC12.1 · Un «Hasta» pasado cerraría la tarea para todos; el que ya tenía puede volver a mandarse.
    if (cierreYaPasado(dueAt, null)) {
      const [ya] = (await sql`
        SELECT due_at FROM classroom_assignments WHERE classroom_id = ${classroomId} AND teacher_quiz_id = ${teacherQuizId} LIMIT 1
      `) as { due_at: string | null }[]
      if (cierreYaPasado(dueAt, ya?.due_at ?? null)) return NextResponse.json({ error: FECHA_DE_LA_TAREA.yaPaso }, { status: 400 })
    }

    // AS2: mandarla sólo a algunos alumnos. Quién es del grupo y del docente lo valida
    // `crearTareaParaAlumnos`; el plan Aula no manda a alumnos sueltos (402).
    if (destinatarios.alumnos) {
      const bloqueo = await bloqueoIndividual(teacher.id, teacher.email, { grupoId: classroomId })
      if (bloqueo) return bloqueo
      const creada = await crearTareaParaAlumnos(
        teacher.id,
        classroomId,
        { teacherQuizId, opensAt: opensAt ?? null, dueAt: dueAt ?? null, maxAttempts: maxAttempts ?? null, sumarSiYaEsta: body.sumar === true },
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
      SELECT a.id, a.opens_at, a.due_at, to_jsonb(a) ->> 'para_varios' AS para_varios,
             to_jsonb(a) ->> 'solo_user_id' AS solo_user_id, to_jsonb(a) ->> 'solo_invitacion_id' AS solo_invitacion_id
      FROM classroom_assignments a
      WHERE a.classroom_id = ${classroomId} AND a.teacher_quiz_id = ${teacherQuizId}
      LIMIT 1
    `) as { id: number; opens_at: Date | string | null; due_at: Date | string | null; para_varios: string | null; solo_user_id?: string | null; solo_invitacion_id?: string | null }[]
    if (previa[0]?.para_varios === 'true') {
      return NextResponse.json({ error: TAREA_PARA_VARIOS.yaMandada, codigo: 'yaMandada' }, { status: 409 })
    }

    // EQB18.2: una individual (028) mandada al grupo se abre a todos. Es la misma asignación (los intentos cuelgan de
    // ella) y una sola sentencia; el upsert no toca `solo_*`. Un diagnóstico no se abre (como en `convertirEnLista`).
    const individual = Boolean(previa[0]?.solo_user_id || previa[0]?.solo_invitacion_id)
    if (individual && quizRows[0].tipo === 'diagnostico') {
      return NextResponse.json({ error: TAREA_PARA_VARIOS.diagnosticoIndividual, codigo: 'yaIndividual' }, { status: 409 })
    }
    // Sólo con `individual` se nombran las columnas: sin la 028 no existen.
    let rows = individual
      ? await sql`
          UPDATE classroom_assignments
          SET opens_at = ${opensAt ?? null}, due_at = ${dueAt ?? null}, max_attempts = ${maxAttempts ?? null},
              solo_user_id = NULL, solo_invitacion_id = NULL, updated_at = NOW()
          WHERE id = ${previa[0].id} AND (to_jsonb(classroom_assignments) ->> 'para_varios') IS DISTINCT FROM 'true'
          RETURNING id, classroom_id, teacher_quiz_id, opens_at, due_at, max_attempts, created_at
        `
      : []

    // Sin filas: o pasó a ser una lista entre la lectura y el UPDATE (no se pisa), o se retiró (sigue al alta).
    if (individual && rows.length === 0) {
      const ahora = (await sql`
        SELECT to_jsonb(a) ->> 'para_varios' AS para_varios
        FROM classroom_assignments a
        WHERE a.classroom_id = ${classroomId} AND a.teacher_quiz_id = ${teacherQuizId}
        LIMIT 1
      `) as { para_varios: string | null }[]
      if (ahora[0]?.para_varios === 'true') {
        return NextResponse.json({ error: TAREA_PARA_VARIOS.yaMandada, codigo: 'yaMandada' }, { status: 409 })
      }
    }

    if (rows.length === 0) rows = await sql`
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

    // EQE6.2: mandarla de nuevo con otra fecha también se avisa (una individual que se abre a todos, no: para el resto es nueva).
    if (previa[0] && !individual && rows[0]) await anotarCambioDeFecha(Number(rows[0].id), previa[0], { opens_at: opensAt ?? null, due_at: dueAt ?? null })

    marcarHitoDespues(teacher.id, 'primera_tarea', { deGrupo: classroomId }) // AW1

    return NextResponse.json({ assignment: rows[0], assignments: await getClassroomAssignments(classroomId) })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]/assignments', operation: 'POST' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosAsignarLaTareaProba },
      { status: 500 }
    )
  }
}
