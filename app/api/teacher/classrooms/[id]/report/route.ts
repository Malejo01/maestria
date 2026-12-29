import { NextResponse } from 'next/server'
import { esDiagnostico, fueDiagnostico } from '@/lib/fue-diagnostico-sql'
import { sql } from '@/lib/db'
import { getTeacherViewer } from '@/lib/auth-session'
import { getOwnedClassroom } from '@/lib/classrooms-server'
import { captureRouteFailure } from '@/lib/observability'
import { cantidadDeDestinatarios, destinatarioDeFila, esDelGrupo, esDeVarios, visibleParaAlumno } from '@/lib/destinatario'
import { entroDespuesDelVencimiento } from '@/lib/tareas-por-alumno'
import { conDestinatarios, tareasConLista } from '@/lib/destinatarios-server'
import { armarOrigen, UMBRAL_TEMA_FLOJO_DEL_GRUPO, MIN_ANSWERS_FOR_TOPIC_SIGNAL } from '@/lib/origen-del-tema'
import { invitadosSinEntrarDelGrupo } from '@/lib/alumnos-docente-server'
import { practicasExtraDelGrupo } from '@/lib/practica-extra-server'
import { ERRORES_API } from '@/lib/textos'
import { esIdDeLaBase } from '@/lib/id-valido'
import { notasPorTareaDeAlumno, porCorregirPorTareaDeAlumno, type FilaDeNotaPorTarea } from '@/lib/notas-por-tarea'

export const dynamic = 'force-dynamic'

/** A topic is only worth flagging once the group has answered it a few times. */
// AQ5: las columnas que cada consulta de abajo selecciona (antes, `Record<string, any>`).
// Fechas y numéricos pasan tal como los entrega el driver; sólo se leen con Number()/String().
type FilaDeAlumno = {
  member_id: number
  user_id: string
  display_name: string
  is_verified: boolean
  joined_at: unknown
  attempt_count: number
  average_score: number | string | null
  best_score: number | string | null
  tareas_hechas: number | null
  ejercicios_practica: number | null
  last_attempt_at: unknown
  passed_count: number
}
type FilaDeTema = { con_sueltas?: boolean; topic_name: string; total: number; correct: number; student_count: number; tareas: number; practicas: number; fechas: unknown }
type FilaDeTemaDeAlumno = { user_id: string; topic_name: string; total: number; correct: number }
type FilaDeTarea = {
  id: number
  teacher_quiz_id: number
  title: string
  question_count: number
  tipo: string | null
  opens_at: unknown
  entregaron?: (string | null)[] | null
  due_at: unknown
  max_attempts: number | null
  destinatario: string | null
  submitted_count: number
  attempt_count: number
  average_score: number | string | null
  solo_user_id: string | null
  solo_invitacion_id: string | null
}

/** Below this accuracy a topic is reported as "flojo". */
const WEAK_TOPIC_THRESHOLD = UMBRAL_TEMA_FLOJO_DEL_GRUPO

function accuracy(correct: number, total: number): number {
  return total > 0 ? correct / total : 0
}

/** La más nueva de dos fechas de la base (cualquiera puede faltar). */
function masReciente(a: unknown, b: unknown): unknown {
  if (!a) return b ?? null
  if (!b) return a
  return new Date(b as string).getTime() > new Date(a as string).getTime() ? b : a
}

/** De peor a mejor, sólo los que tienen respuestas calificadas suficientes. */
function armarTemasDelGrupo(filas: FilaDeTema[]) {
  return filas
    .map((row) => {
      const total = Number(row.total)
      const correct = Number(row.correct)
      return {
        topicName: String(row.topic_name),
        total,
        correct,
        accuracy: accuracy(correct, total),
        studentCount: Number(row.student_count),
        origen: armarOrigen(row),
      }
    })
    .filter((topic) => topic.total >= MIN_ANSWERS_FOR_TOPIC_SIGNAL)
    .sort((a, b) => a.accuracy - b.accuracy)
}

/**
 * GET /api/teacher/classrooms/[id]/report
 *
 * The whole seguimiento panel in one payload: group summary, per-student
 * marks, topic accuracy (both for the group and per student) and how each
 * assigned cuestionario is going.
 *
 * Accuracy is computed from quiz_answers rather than from quiz_attempts.score
 * because a score only says "6 out of 10", while the answers say *which*
 * topics went wrong — which is what actually changes what the teacher does
 * next class.
 *
 * EQB34.3: las respuestas sin calificar (`is_correct` nulo) no entran en el acierto por tema, como tampoco en la nota.
 *
 * L0: las asignaciones individuales (un diagnóstico armado para un alumno) no
 * cuentan para el promedio del grupo, ni para "quién no respondió", ni para la
 * lectura por tema del grupo: van aparte, con el nombre del destinatario. Las
 * columnas se leen con to_jsonb, así que sin la 028 todo es del grupo.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) {
    return NextResponse.json({ error: ERRORES_API.soloDocentesSeguimiento }, { status: 403 })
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

    // AD3a: las tareas para varios alumnos tampoco cuentan para el promedio del grupo (como las individuales).
    const deLista = await tareasConLista(classroomId)

    // LS489: después de comprobar que el grupo es del docente, todas las lecturas van juntas. Los invitados que faltan conservan su
    // propio manejo de error (si falla, el conteo vuelve a ser el de los que entraron).
    const [studentRows, topicRows, studentTopicRows, assignmentRows, extras, invitados, notasRows] = await Promise.all([
      sql`
        SELECT m.id AS member_id,
               m.user_id,
               m.display_name,
               m.is_verified,
               m.joined_at,
               COUNT(a.id)::int                            AS attempt_count,
               -- AK3: la nota es sólo de las TAREAS (con assignment_id, sin diagnósticos) y sale del
               -- mejor intento de cada una; la práctica no tiene nota y no se promedia con ellas.
               (SELECT AVG(mejor) FROM (
                  SELECT MAX(x.score) AS mejor FROM quiz_attempts x
                  WHERE x.user_id = m.user_id AND x.classroom_id = ${classroomId}
                    -- EQB36.1b: sin nada calificado, el 0 guardado no es una nota.
                    AND x.total_questions > COALESCE(x.ungraded_answers, 0)
                    AND (to_jsonb(x) ->> 'practica_extra_id') IS NULL
                    AND x.assignment_id IS NOT NULL
                    AND NOT EXISTS (
                          SELECT 1 FROM classroom_assignments da JOIN teacher_quizzes dq ON dq.id = da.teacher_quiz_id
                          WHERE da.id = x.assignment_id AND ${esDiagnostico('x', 'dq')})
                    AND x.assignment_id NOT IN (
                            SELECT ia.id FROM classroom_assignments ia
                            WHERE ia.classroom_id = ${classroomId}
                              AND (COALESCE(to_jsonb(ia) ->> 'solo_user_id', to_jsonb(ia) ->> 'solo_invitacion_id') IS NOT NULL
                                   OR ia.id = ANY(${deLista}::int[])))
                  GROUP BY x.assignment_id) por_tarea)    AS average_score,
               MAX(a.score) FILTER (WHERE a.total_questions > COALESCE(a.ungraded_answers, 0) AND a.assignment_id IS NOT NULL AND NOT EXISTS (
                            SELECT 1 FROM classroom_assignments da JOIN teacher_quizzes dq ON dq.id = da.teacher_quiz_id
                            WHERE da.id = a.assignment_id AND ${esDiagnostico('a', 'dq')}))  AS best_score,
               COUNT(DISTINCT a.assignment_id) FILTER (WHERE a.assignment_id IS NOT NULL AND NOT EXISTS (
                            SELECT 1 FROM classroom_assignments da JOIN teacher_quizzes dq ON dq.id = da.teacher_quiz_id
                            WHERE da.id = a.assignment_id AND ${esDiagnostico('a', 'dq')}))::int AS tareas_hechas,
               COALESCE(SUM(a.total_questions) FILTER (WHERE a.assignment_id IS NULL AND NOT ${fueDiagnostico('a')}), 0)::int AS ejercicios_practica,
               MAX(a.completed_at)                         AS last_attempt_at,
               COUNT(DISTINCT a.assignment_id) FILTER (WHERE a.passed AND a.assignment_id IS NOT NULL AND NOT EXISTS (
                            SELECT 1 FROM classroom_assignments da JOIN teacher_quizzes dq ON dq.id = da.teacher_quiz_id
                            WHERE da.id = a.assignment_id AND ${esDiagnostico('a', 'dq')}))::int AS passed_count
        FROM classroom_members m
        LEFT JOIN quiz_attempts a
          ON a.user_id = m.user_id AND a.classroom_id = ${classroomId}
         -- P4: las prácticas extra van aparte ("Prácticas extra"), no en el promedio.
         -- Por to_jsonb: sin la 036 la clave no existe y no se excluye nada.
         AND (to_jsonb(a) ->> 'practica_extra_id') IS NULL
         AND (a.assignment_id IS NULL OR a.assignment_id NOT IN (
               SELECT ia.id FROM classroom_assignments ia
               WHERE ia.classroom_id = ${classroomId}
                 AND (COALESCE(to_jsonb(ia) ->> 'solo_user_id', to_jsonb(ia) ->> 'solo_invitacion_id') IS NOT NULL
                      OR ia.id = ANY(${deLista}::int[]))))
        WHERE m.classroom_id = ${classroomId} AND m.status = 'active' AND m.user_id <> ${teacher.id}
        GROUP BY m.id, m.user_id, m.display_name, m.is_verified, m.joined_at
        ORDER BY m.display_name
      `,
      // EQB34.3: cada tema dos veces en una consulta: el del grupo y, para la particular, con las tareas sueltas.
      sql`
        SELECT v.con_sueltas,
               ans.topic_name,
               COUNT(*)::int                                 AS total,
               COUNT(*) FILTER (WHERE ans.is_correct)::int    AS correct,
               COUNT(DISTINCT att.user_id)::int               AS student_count,
               -- AO3: de dónde sale (sólo se cuenta; no cambia el estado del tema).
               COUNT(DISTINCT att.assignment_id)::int         AS tareas,
               COUNT(DISTINCT att.id) FILTER (WHERE att.assignment_id IS NULL)::int AS practicas,
               ARRAY_AGG(DISTINCT to_char(att.completed_at AT TIME ZONE 'America/Argentina/Buenos_Aires', 'YYYY-MM-DD')) AS fechas
        FROM quiz_answers ans
        JOIN quiz_attempts att ON att.id = ans.quiz_attempt_id
        CROSS JOIN (VALUES (false), (true)) AS v(con_sueltas)
        WHERE att.classroom_id = ${classroomId} AND ans.topic_name <> '' AND ans.is_correct IS NOT NULL AND att.user_id <> ${teacher.id}
          AND ans.answer_payload -> 'noCuenta' IS NULL
          -- EQD1.4: el diagnóstico que se quedó sin tarea no entra: no es práctica.
          AND (att.assignment_id IS NOT NULL OR NOT ${fueDiagnostico('att')})
          -- EQB36.3d: sólo de miembros activos, como las tarjetas.
          AND EXISTS (SELECT 1 FROM classroom_members tm
                      WHERE tm.classroom_id = att.classroom_id AND tm.user_id = att.user_id AND tm.status = 'active')
          AND (att.assignment_id IS NULL OR att.assignment_id NOT IN (
                SELECT ia.id FROM classroom_assignments ia
                WHERE ia.classroom_id = ${classroomId}
                  AND (COALESCE(to_jsonb(ia) ->> 'solo_user_id', to_jsonb(ia) ->> 'solo_invitacion_id') IS NOT NULL
                       OR ia.id = ANY(${deLista}::int[])))
               -- Con sueltas: lo que la línea de arriba excluye, menos sus diagnósticos.
               OR (v.con_sueltas AND NOT EXISTS (
                     SELECT 1 FROM classroom_assignments da JOIN teacher_quizzes dq ON dq.id = da.teacher_quiz_id
                     WHERE da.id = att.assignment_id AND ${esDiagnostico('att', 'dq')})))
        GROUP BY v.con_sueltas, ans.topic_name
      `,
      sql`
        SELECT att.user_id,
               ans.topic_name,
               COUNT(*)::int                              AS total,
               COUNT(*) FILTER (WHERE ans.is_correct)::int AS correct
        FROM quiz_answers ans
        JOIN quiz_attempts att ON att.id = ans.quiz_attempt_id
        WHERE att.classroom_id = ${classroomId} AND ans.topic_name <> '' AND ans.is_correct IS NOT NULL AND ans.answer_payload -> 'noCuenta' IS NULL
        GROUP BY att.user_id, ans.topic_name
      `,
      sql`
        SELECT a.id,
               a.teacher_quiz_id,
               a.due_at,
               a.opens_at,
               a.max_attempts,
               q.title,
               q.question_count,
               -- AF1: 'diagnostico' o 'tarea'. Sin la 027 la columna no existe: to_jsonb no rompe.
               to_jsonb(q) ->> 'tipo'               AS tipo,
               to_jsonb(a) ->> 'solo_user_id'       AS solo_user_id,
               to_jsonb(a) ->> 'solo_invitacion_id' AS solo_invitacion_id,
               COALESCE(dm.display_name, di.nombre) AS destinatario,
               COUNT(DISTINCT att.user_id)::int AS submitted_count,
               COUNT(att.id)::int               AS attempt_count,
               -- EQC8.2: quiénes entregaron, para no dar por «llegó tarde» a quien la hizo ni contar a la docente.
               array_agg(DISTINCT att.user_id)  AS entregaron,
               -- Each student counts once, with their best try: averaging raw
               -- attempts would let whoever retried the most drag the class
               -- mark around, which is not what "promedio" means to a teacher.
               (
                 SELECT AVG(best)
                 FROM (
                   SELECT MAX(inner_att.score) AS best
                   FROM quiz_attempts inner_att
                   WHERE inner_att.assignment_id = a.id
                     AND EXISTS (SELECT 1 FROM classroom_members im
                                 WHERE im.classroom_id = a.classroom_id AND im.user_id = inner_att.user_id AND im.status = 'active' AND im.user_id <> ${teacher.id})
                     AND inner_att.total_questions > COALESCE(inner_att.ungraded_answers, 0)
                   GROUP BY inner_att.user_id
                 ) per_student
               ) AS average_score
        FROM classroom_assignments a
        JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
        -- EQB36.3: sólo de miembros activos (como el encabezado): quien ya no está en el grupo no cuenta.
        LEFT JOIN quiz_attempts att ON att.assignment_id = a.id
          AND EXISTS (SELECT 1 FROM classroom_members am
                      WHERE am.classroom_id = a.classroom_id AND am.user_id = att.user_id AND am.status = 'active' AND am.user_id <> ${teacher.id})
        LEFT JOIN classroom_members dm
          ON dm.classroom_id = a.classroom_id AND dm.user_id = to_jsonb(a) ->> 'solo_user_id'
        LEFT JOIN classroom_invitations di
          ON di.id = (to_jsonb(a) ->> 'solo_invitacion_id')::int
        WHERE a.classroom_id = ${classroomId}
        GROUP BY a.id, q.title, q.question_count, to_jsonb(q) ->> 'tipo', dm.display_name, di.nombre
        ORDER BY a.created_at DESC
      `,
      practicasExtraDelGrupo(classroomId),
      // AT3: los invitados que todavía no entraron faltan en toda tarea del grupo entero (no en las de destinatarios).
      invitadosSinEntrarDelGrupo(teacher.id, classroomId).catch((error) => {
        captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]/report', operation: 'invitados' })
        return []
      }),
      // EQB4.2: la mejor nota de cada alumno en cada tarea, para el CSV de notas del grupo (una sola consulta, sin las prácticas extra).
      sql`
        SELECT x.user_id, x.assignment_id, MAX(x.score) FILTER (WHERE x.total_questions > COALESCE(x.ungraded_answers, 0)) AS mejor,
               COUNT(*) FILTER (WHERE x.passed)::int AS aprobados,
               COUNT(*)::int AS intentos, MAX(x.completed_at) AS ultimo,
               COALESCE(SUM(x.ungraded_answers), 0)::int AS sin_calificar,
               -- EQB40.1: para saber si eso pendiente todavía puede cambiar la nota (lib/nota-parcial.ts).
               MAX(x.score) FILTER (WHERE COALESCE(x.ungraded_answers, 0) = 0) AS mejor_completo,
               MAX((x.score * (x.total_questions - x.ungraded_answers) + x.ungraded_answers * 10.0) / NULLIF(x.total_questions, 0)) FILTER (WHERE x.ungraded_answers > 0) AS tope_pendiente
        FROM quiz_attempts x
        WHERE x.classroom_id = ${classroomId}
          AND x.assignment_id IS NOT NULL
          AND (to_jsonb(x) ->> 'practica_extra_id') IS NULL
        GROUP BY x.user_id, x.assignment_id
      `.catch((error: unknown) => {
        captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]/report', operation: 'notas-por-tarea' })
        return []
      }),
    ])
    const notasPorAlumno = notasPorTareaDeAlumno(notasRows as FilaDeNotaPorTarea[])
    const porCorregir = porCorregirPorTareaDeAlumno(notasRows as FilaDeNotaPorTarea[])

    // EQC8.2 · Las cuentas de cada tarea dejan afuera a la docente probando su grupo.
    const paraTareas = (studentRows as FilaDeAlumno[]).filter((row) => String(row.user_id) !== teacher.id)
    const students = paraTareas.map((row) => String(row.user_id))

    // Per-student topic accuracy, grouped so each student carries only their
    // own weak spots instead of the whole matrix.
    const weakByStudent = new Map<string, { topicName: string; correct: number; total: number; accuracy: number }[]>()
    for (const row of studentTopicRows as FilaDeTemaDeAlumno[]) {
      const userId = String(row.user_id)
      const total = Number(row.total)
      const correct = Number(row.correct)
      if (total < MIN_ANSWERS_FOR_TOPIC_SIGNAL) continue

      const rate = accuracy(correct, total)
      if (rate >= WEAK_TOPIC_THRESHOLD) continue

      const list = weakByStudent.get(userId) ?? []
      list.push({ topicName: String(row.topic_name), correct, total, accuracy: rate })
      weakByStudent.set(userId, list)
    }

    for (const list of weakByStudent.values()) {
      list.sort((a, b) => a.accuracy - b.accuracy)
    }

    const studentCount = studentRows.length
    const tareasEntregadas = (studentRows as FilaDeAlumno[]).reduce((n, row) => n + Number(row.tareas_hechas ?? 0), 0)
    // EQB33.3b · Con las mandadas a alumnos sueltos o elegidos (sin diagnósticos): a la particular casi todo se le
    // manda así. Por alumno, para que columna, recuadro y promedio salgan de las mismas entregas. Sin notas leídas,
    // queda lo del grupo.
    const diagnosticos = new Set((assignmentRows as FilaDeTarea[]).filter((t) => t.tipo === 'diagnostico').map((t) => Number(t.id)))
    // EQB33.3c · La actividad (intentos y último) suma lo que la consulta de alumnos excluye: individuales y de lista,
    // también sus diagnósticos, como ya cuentan los del grupo.
    const sueltas = new Set(
      (assignmentRows as FilaDeTarea[])
        .filter((t) => t.solo_user_id != null || t.solo_invitacion_id != null || deLista.includes(Number(t.id)))
        .map((t) => Number(t.id)),
    )
    const actividadSuelta = new Map<string, { intentos: number; ultimo: unknown }>()
    const entregasPorAlumno = new Map<string, { notas: number[]; hechas: number; aprobados: number }>()
    for (const n of notasRows as (FilaDeNotaPorTarea & { aprobados?: number; intentos?: number; ultimo?: unknown })[]) {
      if (sueltas.has(Number(n.assignment_id))) {
        const actividad = actividadSuelta.get(String(n.user_id)) ?? { intentos: 0, ultimo: null }
        actividadSuelta.set(String(n.user_id), { intentos: actividad.intentos + Number(n.intentos ?? 0), ultimo: masReciente(actividad.ultimo, n.ultimo) })
      }
      if (diagnosticos.has(Number(n.assignment_id))) continue
      const suyas = entregasPorAlumno.get(String(n.user_id)) ?? { notas: [], hechas: 0, aprobados: 0 }
      suyas.hechas += 1
      // EQB34.3: «Tareas aprobadas» cuenta tareas, no intentos.
      suyas.aprobados += Number(n.aprobados ?? 0) > 0 ? 1 : 0
      if (n.mejor !== null) suyas.notas.push(Number(n.mejor))
      entregasPorAlumno.set(String(n.user_id), suyas)
    }
    const promediar = (notas: number[]) => (notas.length > 0 ? notas.reduce((a, b) => a + b, 0) / notas.length : null)
    const conSueltas = new Map(
      (studentRows as FilaDeAlumno[]).map((row) => {
        const suyas = entregasPorAlumno.get(String(row.user_id))
        const notas = suyas?.notas ?? []
        return [
          String(row.user_id),
          {
            tareasHechas: Math.max(Number(row.tareas_hechas ?? 0), suyas?.hechas ?? 0),
            averageScore: promediar(notas) ?? (row.average_score === null ? null : Number(row.average_score)),
            bestScore: notas.length > 0 ? Math.max(...notas) : row.best_score === null ? null : Number(row.best_score),
            passedCount: Math.max(Number(row.passed_count ?? 0), suyas?.aprobados ?? 0),
            attemptCount: Number(row.attempt_count ?? 0) + (actividadSuelta.get(String(row.user_id))?.intentos ?? 0),
            lastAttemptAt: masReciente(row.last_attempt_at, actividadSuelta.get(String(row.user_id))?.ultimo),
          },
        ]
      }),
    )
    const totalesConSueltas = [...conSueltas.values()]
    const asignaciones = await conDestinatarios(assignmentRows as FilaDeTarea[])
    const totalAttempts = (studentRows as FilaDeAlumno[]).reduce(
      (sum, row) => sum + Number(row.attempt_count ?? 0),
      0
    )
    const scored = (studentRows as FilaDeAlumno[]).filter((row) => row.average_score !== null)
    const groupAverage =
      scored.length > 0
        ? scored.reduce((sum, row) => sum + Number(row.average_score), 0) / scored.length
        : null

    const topics = armarTemasDelGrupo((topicRows as FilaDeTema[]).filter((t) => !t.con_sueltas))
    const topicsConSueltas = armarTemasDelGrupo((topicRows as FilaDeTema[]).filter((t) => t.con_sueltas))
    const flojos = (temas: typeof topics) => temas.filter((topic) => topic.accuracy < WEAK_TOPIC_THRESHOLD).length

    return NextResponse.json({
      classroom: {
        id: classroom.id,
        name: classroom.name,
        subjectName: classroom.subject_name,
        nivel: classroom.nivel,
        grado: classroom.grado,
      },
      summary: {
        studentCount,
        // AT3: invitados que no entraron todavía (cuentan como alumnos del grupo en la cabecera).
        invitedCount: invitados.length,
        // Students who never opened anything — the number a teacher chases.
        // EQB27.3b: los invitados tampoco respondieron nada (mismo número que el filtro de la planilla).
        inactiveCount: (studentRows as FilaDeAlumno[]).filter((row) => Number(row.attempt_count) === 0).length + invitados.length,
        totalAttempts,
        groupAverage,
        // AK3: la nota del grupo es sólo de tareas; lo practicado va aparte, en ejercicios.
        tareasEntregadas,
        tareasEntregadasConSueltas: totalesConSueltas.reduce((n, a) => n + a.tareasHechas, 0),
        inactiveCountConSueltas: totalesConSueltas.filter((a) => a.attemptCount === 0).length + invitados.length,
        groupAverageConSueltas: promediar(totalesConSueltas.flatMap((a) => (a.averageScore === null ? [] : [a.averageScore]))),
        ejerciciosPractica: (studentRows as FilaDeAlumno[]).reduce((n, row) => n + Number(row.ejercicios_practica ?? 0), 0),
        weakTopicCount: flojos(topics),
        weakTopicCountConSueltas: flojos(topicsConSueltas),
      },
      students: (studentRows as FilaDeAlumno[]).map((row) => ({
        memberId: Number(row.member_id),
        userId: String(row.user_id),
        displayName: String(row.display_name),
        isVerified: Boolean(row.is_verified),
        joinedAt: row.joined_at,
        attemptCount: Number(row.attempt_count),
        averageScore: row.average_score === null ? null : Number(row.average_score),
        bestScore: row.best_score === null ? null : Number(row.best_score),
        passedCount: Number(row.passed_count),
        tareasHechas: Number(row.tareas_hechas ?? 0),
        ejerciciosPractica: Number(row.ejercicios_practica ?? 0),
        lastAttemptAt: row.last_attempt_at,
        weakTopics: (weakByStudent.get(String(row.user_id)) ?? []).slice(0, 3),
        practicasExtra: extras.get(String(row.user_id)) ?? null,
        notasPorTarea: notasPorAlumno.get(String(row.user_id)) ?? {},
        conSueltas: conSueltas.get(String(row.user_id)),
        ...(porCorregir.has(String(row.user_id)) ? { porCorregirPorTarea: porCorregir.get(String(row.user_id)) } : {}),
      })),
      topics,
      topicsConSueltas,
      // EQB27.3: la planilla los lista junto a los que ya entraron.
      invitados: invitados.map(({ id, nombre }) => ({ id, nombre })),
      assignments: asignaciones.map((row) => {
        // EQB40.1: lo que falta corregir de la tarea, entre sus miembros activos (es lo que mueve su promedio).
        const porCorregirDeLaTarea = students.reduce((n, userId) => n + (porCorregir.get(userId)?.[String(row.id)] ?? 0), 0)
        const entregaron = new Set((row.entregaron ?? []) as (string | null)[])
        const submitted = Number(row.submitted_count) - (entregaron.has(teacher.id) ? 1 : 0)
        const destinatario = destinatarioDeFila(row)
        const individual = !esDelGrupo(destinatario) && !esDeVarios(destinatario)
        // EQB36.3c: una suelta o de varios que ya no tiene a nadie activo. Sigue en la lista (hay que poder cerrarla o quitarla), marcada.
        const sinDestinatariosActivos =
          destinatario.soloUserId !== null
            ? !students.includes(destinatario.soloUserId)
            : !esDelGrupo(destinatario) && cantidadDeDestinatarios(destinatario, students) === 0
        // EQC8.2 · Quien llegó al grupo después del vencimiento y no la entregó va aparte: no «falta» (misma regla que «Para hoy»).
        const miembrosTarde = sinDestinatariosActivos
          ? 0
          : paraTareas.filter(
              (s) => visibleParaAlumno(destinatario, String(s.user_id)) && !entregaron.has(String(s.user_id)) && entroDespuesDelVencimiento(s.joined_at, row.due_at),
            ).length
        const sumadosTarde = sinDestinatariosActivos
          ? 0
          : invitados.filter(
              (i) =>
                (esDelGrupo(destinatario) || destinatario.soloInvitacionId === i.id || Boolean(destinatario.lista?.invitacionIds.includes(i.id))) &&
                entroDespuesDelVencimiento(i.creadaEl, row.due_at),
            ).length
        const llegaronTarde = miembrosTarde + sumadosTarde
        return {
          id: Number(row.id),
          // W2: el cuestionario, para duplicarlo y mandarlo a otro grupo.
          teacherQuizId: Number(row.teacher_quiz_id),
          title: String(row.title),
          questionCount: Number(row.question_count),
          tipo: row.tipo ? String(row.tipo) : 'tarea',
          opensAt: row.opens_at,
          dueAt: row.due_at,
          maxAttempts: row.max_attempts === null ? null : Number(row.max_attempts),
          submittedCount: submitted,
          // N son sus destinatarios: el grupo, uno, o los de la lista que siguen en el grupo.
          pendingCount: sinDestinatariosActivos
            ? 0
            : Math.max(0, cantidadDeDestinatarios(destinatario, students) + (esDelGrupo(destinatario) ? invitados.length : 0) - submitted - llegaronTarde),
          ...(llegaronTarde > 0 ? { lateCount: llegaronTarde } : {}),
          ...(sumadosTarde > 0 ? { lateGuests: true } : {}),
          sinDestinatariosActivos,
          ...(porCorregirDeLaTarea > 0 ? { porCorregir: porCorregirDeLaTarea } : {}),
          individual,
          // AD3a: para varios alumnos elegidos (no es «individual»: no tiene un solo destinatario).
          deVarios: esDeVarios(destinatario),
          destinatariosTotal: esDeVarios(destinatario) ? cantidadDeDestinatarios(destinatario, students) : null,
          // EQB38.1: cuántos se eligieron, sigan o no. Una para uno solo se guarda como lista: esto da el singular.
          destinatariosElegidos: individual ? 1 : esDeVarios(destinatario) ? (destinatario.lista ? destinatario.lista.userIds.length + destinatario.lista.invitacionIds.length : 0) : null,
          destinatario: individual ? (row.destinatario ? String(row.destinatario) : null) : null,
          attemptCount: Number(row.attempt_count),
          averageScore: row.average_score === null ? null : Number(row.average_score),
        }
      }),
      thresholds: { weakTopic: WEAK_TOPIC_THRESHOLD, minAnswers: MIN_ANSWERS_FOR_TOPIC_SIGNAL },
    })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]/report', operation: 'GET' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosArmarElSeguimientoProba },
      { status: 500 }
    )
  }
}
