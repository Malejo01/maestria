import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { getTeacherViewer } from '@/lib/auth-session'
import { getOwnedClassroom, parseOptionalDate, parseOptionalPositiveInt } from '@/lib/classrooms-server'
import { captureRouteFailure } from '@/lib/observability'
import { invitadosSinEntrarDelGrupo } from '@/lib/alumnos-docente-server'
import { entroDespuesDelVencimiento } from '@/lib/tareas-por-alumno'
import { destinatarioDeFila, esDelGrupo, visibleParaAlumno } from '@/lib/destinatario'
import { conDestinatarios } from '@/lib/destinatarios-server'
import { CODIGO_CIERRE_ANTES_DE_APERTURA } from '@/lib/classrooms'
import { leerCuerpoJson, pedidoIlegible } from '@/lib/cuerpo-json'
import { ERRORES_API, FECHA_DE_LA_TAREA } from '@/lib/textos'
import { cierreYaPasado } from '@/lib/fecha-de-cierre'
import { anotarCambioDeFecha } from '@/lib/cambio-de-fecha-server'
import { otroIntentoDeLaTarea, quitarPlazos } from '@/lib/intentos-de-mas-server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { leerEnVivo } from '@/lib/en-vivo-server'
import { pendientesDeFila, pendientesDelPromedio } from '@/lib/nota-parcial'
import { resumenDeCasillas } from '@/lib/en-vivo'
import { armarTemas, intentoDesdeFila, temasDeIntentos, temasFlojosDeUnaTarea } from '@/lib/alumnos-docente'

export const dynamic = 'force-dynamic'

async function loadContext(
  params: Promise<{ id: string; assignmentId: string }>,
  teacherId: string
): Promise<{ classroomId: number; assignmentId: number } | null> {
  const { id, assignmentId } = await params
  const classroomId = Number(id)
  const parsedAssignmentId = Number(assignmentId)

  if (!esIdDeLaBase(classroomId)) return null
  if (!esIdDeLaBase(parsedAssignmentId)) return null

  const classroom = await getOwnedClassroom(classroomId, teacherId)
  return classroom ? { classroomId, assignmentId: parsedAssignmentId } : null
}

/** Forma de las filas de abajo — DDL en scripts/015-classrooms.sql y 028. */
interface FilaDeAlumnoEnTarea {
  member_id: number
  user_id: string
  display_name: string
  is_verified: boolean
  intentos: number
  mejor: string | number | null
  promedio: string | number | null
  ultimo: string | null
  por_corregir?: number
  joined_at?: unknown
  mejor_completo?: string | number | null
  tope_pendiente?: string | number | null
}

/** EQB3.2 · Un alumno con 0 intentos y estado `termino` en «En vivo» (no debería pasar: `termino` es tener intentos guardados) cae en «empezó»: no se lo manda a «sin empezar». */
/** EQB3.2 · «Hecha» si entregó; «empezó» (respondidas de total) si «En vivo» ya lo vio adentro; si no, «sin empezar». */
function estadoDelAlumno(intentos: number, fila: { estado: string; casillas: readonly { estado: string }[] } | undefined) {
  if (intentos > 0) return { estado: 'hecha' as const, respondidas: null, total: null }
  if (!fila || fila.estado === 'sin_empezar') return { estado: 'sin_empezar' as const, respondidas: null, total: null }
  const { respondidas, total } = resumenDeCasillas(fila.casillas as Parameters<typeof resumenDeCasillas>[0])
  return { estado: 'empezo' as const, respondidas, total: total > 0 ? total : null }
}

/**
 * GET — M4: quién hizo UNA tarea del grupo. Por alumno activo: cuántos
 * intentos, la mejor nota, el promedio y cuándo fue el último. Una tarea
 * individual (L0) lista sólo a su destinatario.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; assignmentId: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) {
    return NextResponse.json({ error: ERRORES_API.soloDocentesSeguimiento }, { status: 403 })
  }

  const context = await loadContext(params, teacher.id)
  if (!context) {
    return NextResponse.json({ error: ERRORES_API.asignacionNoEncontrada }, { status: 404 })
  }

  try {
    // LS489: la lista de alumnos con sus intentos no depende de la tarea (el grupo ya se comprobó en loadContext): se leen juntas.
    // Si la tarea no existe, se responde 404 igual que antes (la lectura de alumnos se descarta).
    const [tareasLeidas, filasLeidas, enVivoLeido, respuestasLeidas] = await Promise.allSettled([
      sql`
        SELECT a.id, a.due_at, q.title, q.subject_name,
               to_jsonb(a) ->> 'solo_user_id' AS solo_user_id,
               to_jsonb(a) ->> 'solo_invitacion_id' AS solo_invitacion_id
        FROM classroom_assignments a
        JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
        WHERE a.id = ${context.assignmentId} AND a.classroom_id = ${context.classroomId}
        LIMIT 1
      ` as unknown as Promise<{ id: number; due_at?: unknown; title: string; subject_name: string | null; solo_user_id: string | null; solo_invitacion_id: string | null }[]>,
      sql`
        SELECT m.id AS member_id, m.user_id, m.display_name, m.is_verified, m.joined_at,
               COUNT(a.id)::int    AS intentos,
               -- EQB36.1b: sin nada calificado, el 0 guardado no es una nota (el intento sí cuenta).
               MAX(a.score) FILTER (WHERE a.total_questions > COALESCE(a.ungraded_answers, 0)) AS mejor,
               AVG(a.score) FILTER (WHERE a.total_questions > COALESCE(a.ungraded_answers, 0)) AS promedio,
               MAX(a.completed_at) AS ultimo,
               -- EQB39.2: con algo sin corregir, la nota es parcial.
               COALESCE(SUM(a.ungraded_answers), 0)::int AS por_corregir,
               MAX(a.score) FILTER (WHERE COALESCE(a.ungraded_answers, 0) = 0) AS mejor_completo,
               MAX((a.score * (a.total_questions - a.ungraded_answers) + a.ungraded_answers * 10.0) / NULLIF(a.total_questions, 0)) FILTER (WHERE a.ungraded_answers > 0) AS tope_pendiente
        FROM classroom_members m
        LEFT JOIN quiz_attempts a ON a.user_id = m.user_id AND a.assignment_id = ${context.assignmentId}
        WHERE m.classroom_id = ${context.classroomId} AND m.status = 'active' AND m.user_id <> (SELECT teacher_id FROM classrooms WHERE id = m.classroom_id)
        GROUP BY m.id, m.user_id, m.display_name, m.is_verified, m.joined_at
        ORDER BY m.display_name
      ` as unknown as Promise<FilaDeAlumnoEnTarea[]>,
      // EQB3.2: quién empezó y no terminó sale de lo mismo que lee «En vivo» (una lectura, sin tablas nuevas).
      leerEnVivo(context.classroomId, context.assignmentId),
      // EQB8.1: los temas de cada alumno en ESTA tarea, de todos juntos en una consulta (no una por alumno). Mismo cálculo que la ficha (`leerTemas`), acotado a la tarea.
      sql`
        SELECT att.id, att.user_id, att.assignment_id, att.topics,
               att.correct_answers, att.total_questions, att.ungraded_answers,
               to_char(att.completed_at AT TIME ZONE 'America/Argentina/Buenos_Aires', 'YYYY-MM-DD') AS dia,
               (SELECT COALESCE(json_agg(json_build_object('t', g.t, 'c', g.c, 'n', g.n)), '[]'::json)
                  FROM (SELECT q.topic_name AS t, q.is_correct AS c, COUNT(*) AS n
                          FROM quiz_answers q WHERE q.quiz_attempt_id = att.id AND q.answer_payload -> 'noCuenta' IS NULL
                         GROUP BY q.topic_name, q.is_correct) g) AS respuestas
        FROM quiz_attempts att
        WHERE att.assignment_id = ${context.assignmentId}
          AND att.classroom_id = ${context.classroomId}
          -- Solo el mejor intento de cada alumno, el mismo que da la nota.
          AND att.id = (SELECT b.id FROM quiz_attempts b WHERE b.user_id = att.user_id AND b.assignment_id = att.assignment_id ORDER BY (b.total_questions > COALESCE(b.ungraded_answers, 0)) DESC, b.score DESC NULLS LAST, b.completed_at DESC LIMIT 1)
      ` as unknown as Promise<Record<string, unknown>[]>,
    ])
    // Sin esa lectura (falla): sin temas, y el mensaje queda como antes.
    let flojosPorAlumno = new Map<string, string[]>()
    if (respuestasLeidas.status === 'fulfilled') {
      try {
        const porAlumno = temasDeIntentos(respuestasLeidas.value.map(intentoDesdeFila), { sinRespaldo: true })
        flojosPorAlumno = new Map([...porAlumno].map(([userId, temas]) => [userId, temasFlojosDeUnaTarea(armarTemas(temas))]))
      } catch (error) {
        captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]/assignments/[assignmentId]', operation: 'temas-flojos' })
      }
    } else captureRouteFailure(respuestasLeidas.reason, { endpoint: '/api/teacher/classrooms/[id]/assignments/[assignmentId]', operation: 'temas-flojos' })
    // Sin «En vivo» (sin la 060, o falla): quien no entregó queda «sin empezar», como antes.
    const enVivo = enVivoLeido.status === 'fulfilled' ? enVivoLeido.value : null
    if (enVivoLeido.status === 'rejected') captureRouteFailure(enVivoLeido.reason, { endpoint: '/api/teacher/classrooms/[id]/assignments/[assignmentId]', operation: 'en-vivo' })
    // Sin la 060 (`conProgreso` en falso) o sin lectura, «empezó» no se puede saber: la planilla no ofrece ese estado.
    const estadoDisponible = Boolean(enVivo?.conProgreso)
    const enVivoPorAlumno = new Map((enVivo?.alumnos ?? []).map((a) => [a.userId, a]))

    // LS489b: la tarea manda. Si no existe, 404 aunque la lectura de alumnos haya fallado; si existe, una falla de cualquiera de las dos es la de siempre.
    if (tareasLeidas.status === 'rejected') throw tareasLeidas.reason
    const tareas = tareasLeidas.value
    if (!tareas[0]) {
      return NextResponse.json({ error: ERRORES_API.asignacionNoEncontrada }, { status: 404 })
    }
    if (filasLeidas.status === 'rejected') throw filasLeidas.reason
    // EQC8.2 · La docente probando su grupo no es una alumna: ni en la lista ni en las cuentas.
    const filas = filasLeidas.value.filter((f) => f.user_id !== teacher.id)
    // AD3a: si la tarea es para varios, su lista (sin la 052 no cambia nada).
    const [tarea] = (await conDestinatarios([tareas[0]])) as typeof tareas

    const destinatario = destinatarioDeFila(tarea as unknown as Record<string, unknown>)
    const numero = (v: string | number | null) => (v === null ? null : Number(v))
    // AT3: en una tarea de todo el grupo también falta quien fue invitado y todavía no entró. En las de
    // destinatarios (052) o individuales siguen faltando sólo ellos. Si la lectura falla, la lista es la de antes.
    // EQB1.2b: en una individual o de destinatarios, los invitados que faltan son los suyos (los mismos que ya lee la docente del grupo, filtrados por la tarea).
    const pendientes = await invitadosSinEntrarDelGrupo(teacher.id, context.classroomId).catch((error) => {
      captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]/assignments/[assignmentId]', operation: 'invitados' })
      return []
    })
    const suyos = new Set<number>([...(destinatario.soloInvitacionId !== null ? [Number(destinatario.soloInvitacionId)] : []), ...(destinatario.lista?.invitacionIds ?? [])])
    const invitados = esDelGrupo(destinatario) ? pendientes : pendientes.filter((i) => suyos.has(i.id))

    // EQE6.1: a quién se le puede dar otro intento. Sin la 089, o si falla, no se ofrece.
    const otroIntento = await otroIntentoDeLaTarea(context.classroomId, context.assignmentId).catch((error) => {
      captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]/assignments/[assignmentId]', operation: 'otro-intento' })
      return null
    })

    return NextResponse.json({
      ...(otroIntento?.vencida ? { vencida: true } : {}),
      tarea: { id: Number(tarea.id), titulo: tarea.title, materia: tarea.subject_name?.trim() || null },
      // EQC8.2 · A quien llegó después del vencimiento no se lo esconde: se lo marca (misma regla que «Para hoy»).
      invitados: invitados.map((i) => ({ id: i.id, nombre: i.nombre, ...(entroDespuesDelVencimiento(i.creadaEl, tarea.due_at) ? { entroDespues: true } : {}) })),
      estadoDisponible,
      alumnos: filas
        .filter((f) => visibleParaAlumno(destinatario, f.user_id))
        .map((f) => ({
          ...estadoDelAlumno(Number(f.intentos), enVivoPorAlumno.get(f.user_id)),
          ...(Number(f.intentos) === 0 && entroDespuesDelVencimiento(f.joined_at, tarea.due_at) ? { entroDespues: true } : {}),
          ...(!otroIntento ? {} : !otroIntento.puedeRendir(f.user_id, Number(f.intentos)) ? { sePuedeDarOtro: true } : otroIntento.plazoPropio(f.user_id) ? { plazoPropio: otroIntento.plazoPropio(f.user_id) } : {}),
          memberId: Number(f.member_id),
          userId: f.user_id,
          nombre: f.display_name,
          verificado: Boolean(f.is_verified),
          intentos: Number(f.intentos),
          mejor: numero(f.mejor),
          promedio: numero(f.promedio),
          ultimo: f.ultimo,
          ...(pendientesDeFila({ ...f, sin_calificar: f.por_corregir }) > 0 ? { porCorregir: Number(f.por_corregir) } : {}),
          // EQB40.1b: el promedio junta todos los intentos.
          ...(f.promedio !== null && pendientesDelPromedio({ sin_calificar: f.por_corregir }) > 0 ? { porCorregirDelPromedio: Number(f.por_corregir) } : {}),
          // EQB8.1: los temas flojos de este alumno en la tarea (vacío si no hay datos de tema).
          temasFlojos: flojosPorAlumno.get(f.user_id) ?? [],
        })),
    })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]/assignments/[assignmentId]', operation: 'GET' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosLeerLaTareaProba },
      { status: 500 },
    )
  }
}

// PATCH — move the dates or change the attempt cap of an already-published quiz.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string; assignmentId: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) {
    return NextResponse.json({ error: ERRORES_API.soloDocentesPuedenEditarAsignaciones }, { status: 403 })
  }

  const context = await loadContext(params, teacher.id)
  if (!context) {
    return NextResponse.json({ error: ERRORES_API.asignacionNoEncontrada }, { status: 404 })
  }

  try {
    const existing = await sql`
      SELECT id, opens_at, due_at, max_attempts
      FROM classroom_assignments
      WHERE id = ${context.assignmentId} AND classroom_id = ${context.classroomId}
      LIMIT 1
    `

    if (existing.length === 0) {
      return NextResponse.json({ error: ERRORES_API.asignacionNoEncontrada }, { status: 404 })
    }

    const body = await leerCuerpoJson(req)
    if (!body) return pedidoIlegible()
    const parsedOpensAt = parseOptionalDate(body?.opensAt)
    const parsedDueAt = parseOptionalDate(body?.dueAt)
    const parsedMaxAttempts = parseOptionalPositiveInt(body?.maxAttempts)

    // undefined means "not sent"; it only signals a bad value when the client
    // actually included the field.
    if (parsedOpensAt === undefined && body?.opensAt !== undefined) {
      return NextResponse.json({ error: ERRORES_API.laFechaDeAperturaNoEs }, { status: 400 })
    }
    if (parsedDueAt === undefined && body?.dueAt !== undefined) {
      return NextResponse.json({ error: ERRORES_API.laFechaLimiteNoEsValida }, { status: 400 })
    }
    if (parsedMaxAttempts === undefined && body?.maxAttempts !== undefined) {
      return NextResponse.json({ error: ERRORES_API.elMaximoDeIntentosDebeSer }, { status: 400 })
    }

    const opensAt = parsedOpensAt === undefined ? existing[0].opens_at : parsedOpensAt
    // EQC12.1 · «Cerrar tarea» cierra con la hora del servidor. Elegir una fecha que ya pasó no vale, salvo que sea la que
    // tenía o la que repone «Deshacer».
    const cerrar = body?.cerrar === true
    if (!cerrar && body?.restaurar !== true && cierreYaPasado(parsedDueAt, existing[0].due_at)) {
      return NextResponse.json({ error: FECHA_DE_LA_TAREA.yaPaso }, { status: 400 })
    }
    const dueAt = cerrar ? new Date() : parsedDueAt === undefined ? existing[0].due_at : parsedDueAt
    const maxAttempts = parsedMaxAttempts === undefined ? existing[0].max_attempts : parsedMaxAttempts

    if (opensAt && dueAt && new Date(opensAt) >= new Date(dueAt)) {
      return NextResponse.json({ error: ERRORES_API.laFechaLimiteTieneQueSer, codigo: CODIGO_CIERRE_ANTES_DE_APERTURA }, { status: 400 })
    }

    const rows = await sql`
      UPDATE classroom_assignments
      SET opens_at = ${opensAt}, due_at = ${dueAt}, max_attempts = ${maxAttempts}, updated_at = NOW()
      WHERE id = ${context.assignmentId} AND classroom_id = ${context.classroomId}
      RETURNING id, classroom_id, teacher_quiz_id, opens_at, due_at, max_attempts, created_at
    `

    // EQE6.1: cerrar a mano cierra también para quien tenía su propio plazo.
    if (rows[0] && cerrar) await quitarPlazos(context.assignmentId)

    // EQE6.2: el alumno se entera por la campanita. «Deshacer» un cierre no es una novedad: la tarea queda como estaba.
    if (rows[0] && !cerrar && body?.restaurar !== true) {
      await anotarCambioDeFecha(context.assignmentId, existing[0] as Parameters<typeof anotarCambioDeFecha>[1], { opens_at: opensAt, due_at: dueAt })
    }

    return NextResponse.json({ assignment: rows[0] })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]/assignments/[assignmentId]', operation: 'PATCH' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosActualizarLaAsignacionProba },
      { status: 500 }
    )
  }
}

// DELETE — unpublish. The quiz itself and any attempts already made survive;
// only the link to the aula goes away (quiz_attempts.assignment_id → NULL).
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string; assignmentId: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) {
    return NextResponse.json({ error: ERRORES_API.soloDocentesPuedenQuitarAsignaciones }, { status: 403 })
  }

  const context = await loadContext(params, teacher.id)
  if (!context) {
    return NextResponse.json({ error: ERRORES_API.asignacionNoEncontrada }, { status: 404 })
  }

  try {
    const deleted = await sql`
      DELETE FROM classroom_assignments
      WHERE id = ${context.assignmentId} AND classroom_id = ${context.classroomId}
      RETURNING id
    `

    if (deleted.length === 0) {
      return NextResponse.json({ error: ERRORES_API.asignacionNoEncontrada }, { status: 404 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]/assignments/[assignmentId]', operation: 'DELETE' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosQuitarLaAsignacionProba },
      { status: 500 }
    )
  }
}
