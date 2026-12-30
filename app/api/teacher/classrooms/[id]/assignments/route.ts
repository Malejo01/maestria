import { NextResponse } from 'next/server'
import { frenoPorBorrador } from '@/lib/borrador-docente-server'
import { sql } from '@/lib/db'
import { marcarHitoDespues } from '@/lib/hitos-server'
import { getTeacherViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { aulaSinPrograma } from '@/lib/aula-pendiente'
import { MANDAR_A_ALUMNOS, PROGRAMA_PENDIENTE, REVISA_Y_APROBA, TAREA_PARA_VARIOS, ERRORES_API, FECHA_DE_LA_TAREA, FUERA_DEL_CUPO } from '@/lib/textos'
import { cierreYaPasado } from '@/lib/fecha-de-cierre'
import { CODIGO_SIN_APROBAR } from '@/lib/revisa-y-aproba'
import { crearTareaParaAlumnos, type AlumnoDestinatario } from '@/lib/destinatarios-server'
import { pendientesDelGrupo } from '@/lib/invitaciones-pendientes-server'
import { leerDestinatariosDelPedido, respuestaDelMotivo } from '@/lib/destinatarios-pedido'
import { quedaAfuera } from '@/lib/fuera-del-cupo'
import { fueraDelCupoDelGrupo } from '@/lib/fuera-del-cupo-server'
import { bloqueoIndividual, bloqueoParaMandar } from '@/lib/planes-server'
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

const nadieConCupo = () => NextResponse.json({ error: FUERA_DEL_CUPO.nadie, codigo: 'fueraDelCupo' }, { status: 409 })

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

    // L59 (K11): con el plan vencido no se manda nada guardado.
    const vencido = await bloqueoParaMandar(teacher.id, teacher.email, { grupoId: classroomId })
    if (vencido) return vencido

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
      const pedidos = destinatarios.alumnos
      const bloqueo = await bloqueoIndividual(teacher.id, teacher.email, { grupoId: classroomId })
      if (bloqueo) return bloqueo
      // L59 (O3): con un plan pago pasado de cupo, a los de afuera no les llega.
      const fuera = await fueraDelCupoDelGrupo(teacher.id, teacher.email, classroomId)
      const reciben = fuera ? pedidos.filter((a) => !quedaAfuera(fuera, a)) : pedidos
      if (reciben.length === 0 && pedidos.length > 0) return nadieConCupo()
      const excluidos = pedidos.length - reciben.length
      const creada = await crearTareaParaAlumnos(
        teacher.id,
        classroomId,
        { teacherQuizId, opensAt: opensAt ?? null, dueAt: dueAt ?? null, maxAttempts: maxAttempts ?? null, sumarSiYaEsta: body.sumar === true },
        reciben,
      )
      if (!creada.ok) {
        const { status, error, codigo } = respuestaDelMotivo(creada.motivo)
        return NextResponse.json({ error, ...(codigo ? { codigo } : {}) }, { status })
      }
      return NextResponse.json({
        assignment: { id: creada.assignmentId, classroom_id: classroomId, teacher_quiz_id: teacherQuizId },
        destinatarios: reciben.length,
        ...(excluidos > 0 ? { fueraDelCupo: excluidos } : {}),
        assignments: await getClassroomAssignments(classroomId),
      })
    }

    // AD3a: si ese cuestionario ya se mandó a algunos alumnos, mandarlo «al grupo» no
    // lo abre a todos (el upsert no toca la marca): se pide retirarla primero.
    const previa = (await sql`
      SELECT a.id, to_jsonb(a) ->> 'para_varios' AS para_varios,
             to_jsonb(a) ->> 'solo_user_id' AS solo_user_id, to_jsonb(a) ->> 'solo_invitacion_id' AS solo_invitacion_id
      FROM classroom_assignments a
      WHERE a.classroom_id = ${classroomId} AND a.teacher_quiz_id = ${teacherQuizId}
      LIMIT 1
    `) as { id: number; para_varios: string | null; solo_user_id?: string | null; solo_invitacion_id?: string | null }[]
    if (previa[0]?.para_varios === 'true') {
      if (body.sumarALosQueFaltan !== true) return NextResponse.json({ error: TAREA_PARA_VARIOS.yaMandada, codigo: 'yaMandada' }, { status: 409 })
      return await mandarALosQueFaltan(teacher.id, teacher.email, classroomId, teacherQuizId)
    }

    // EQB18.2: una individual (028) mandada al grupo se abre a todos. Es la misma asignación (los intentos cuelgan de
    // ella) y una sola sentencia; el upsert no toca `solo_*`. Un diagnóstico no se abre (como en `convertirEnLista`).
    const individual = Boolean(previa[0]?.solo_user_id || previa[0]?.solo_invitacion_id)
    if (individual && quizRows[0].tipo === 'diagnostico') {
      return NextResponse.json({ error: TAREA_PARA_VARIOS.diagnosticoIndividual, codigo: 'yaIndividual' }, { status: 409 })
    }
    // L59 (O3): una tarea nueva para el grupo (o una individual que se abre) se guarda para la lista de los que
    // tienen cupo, solo si hay alguien afuera. Una que el grupo ya tenía no se toca.
    const fuera = previa.length === 0 || individual ? await fueraDelCupoDelGrupo(teacher.id, teacher.email, classroomId) : null
    if (fuera) {
      if (fuera.adentro.length === 0) return nadieConCupo()
      const creada = await crearTareaParaAlumnos(
        teacher.id,
        classroomId,
        individual
          ? { teacherQuizId, sumarSiYaEsta: true, cierreNuevo: dueAt ?? null }
          : { teacherQuizId, opensAt: opensAt ?? null, dueAt: dueAt ?? null, maxAttempts: maxAttempts ?? null },
        fuera.adentro,
      )
      if (!creada.ok) {
        const { status, error, codigo } = respuestaDelMotivo(creada.motivo)
        return NextResponse.json({ error, ...(codigo ? { codigo } : {}) }, { status })
      }
      // Las fechas, recién con la lista hecha: si falla, la individual queda como estaba.
      if (individual) {
        await sql`
          UPDATE classroom_assignments
          SET opens_at = ${opensAt ?? null}, due_at = ${dueAt ?? null}, max_attempts = ${maxAttempts ?? null}, updated_at = NOW()
          WHERE id = ${previa[0].id}
        `
      }
      return NextResponse.json({
        assignment: {
          id: creada.assignmentId,
          classroom_id: classroomId,
          teacher_quiz_id: teacherQuizId,
          opens_at: opensAt ?? null,
          due_at: dueAt ?? null,
          max_attempts: maxAttempts ?? null,
        },
        fueraDelCupo: fuera.userIds.length + fuera.invitacionIds.length,
        assignments: await getClassroomAssignments(classroomId),
      })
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

/**
 * L62-3 · Suma a la lista de la tarea a los del grupo que todavía no la tienen (miembros activos e invitaciones
 * pendientes, sin los que quedan fuera del cupo). No toca fechas ni intentos, y no repite a quien ya estaba. Es mandar
 * «al grupo», así que no pasa por el freno de alumnos sueltos.
 */
async function mandarALosQueFaltan(teacherId: string, email: string | null, classroomId: number, teacherQuizId: number) {
  const fuera = await fueraDelCupoDelGrupo(teacherId, email, classroomId)
  let reciben: AlumnoDestinatario[]
  if (fuera) {
    if (fuera.adentro.length === 0) return nadieConCupo()
    reciben = fuera.adentro
  } else {
    const miembros = (await sql`
      SELECT user_id FROM classroom_members WHERE classroom_id = ${classroomId} AND status = 'active'
    `) as { user_id: string }[]
    const pendientes = await pendientesDelGrupo(classroomId)
    reciben = [...miembros.map((m) => ({ userId: m.user_id })), ...pendientes.map((i) => ({ invitacionId: i.id }))]
  }
  const creada = await crearTareaParaAlumnos(teacherId, classroomId, { teacherQuizId, sumarSiYaEsta: true }, reciben)
  if (!creada.ok) {
    const { status, error, codigo } = respuestaDelMotivo(creada.motivo)
    return NextResponse.json({ error, ...(codigo ? { codigo } : {}) }, { status })
  }
  const excluidos = fuera ? fuera.userIds.length + fuera.invitacionIds.length : 0
  return NextResponse.json({
    assignment: { id: creada.assignmentId, classroom_id: classroomId, teacher_quiz_id: teacherQuizId },
    destinatarios: reciben.length,
    ...(excluidos > 0 ? { fueraDelCupo: excluidos } : {}),
    assignments: await getClassroomAssignments(classroomId),
  })
}
