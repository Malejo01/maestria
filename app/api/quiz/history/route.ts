import { errorParaLog } from '@/lib/log-seguro'
import { esDiagnostico } from '@/lib/fue-diagnostico-sql'
import { sql } from '@/lib/db'
import { pendientesQueCambian } from '@/lib/nota-parcial'
import { getViewer } from '@/lib/auth-session'
import { NextResponse } from 'next/server'
import { esIdDeLaBase } from '@/lib/id-valido'
import type { MejorDeTarea, ReinforceTopic, SubjectModeTotals } from '@/lib/types'
import { temasAReforzar } from '@/lib/a-reforzar-alumno-server'
import { dominioPorTema, intentoDesdeFila } from '@/lib/alumnos-docente'
import { intentoParaElAlumno } from '@/lib/diagnostico-intento'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * Forma del SELECT sobre `quiz_attempts` — ver scripts/001-create-tables.sql.
 *
 * Dos columnas no se mapean al tipo que uno esperaría:
 *
 *  - `score` es DECIMAL(4,2), y el driver de Postgres devuelve los numeric como
 *    string para no perder precisión. Por eso todos los consumidores ya lo
 *    envuelven en `Number(...)` (ver app/(app)/history/page.tsx).
 *  - `completed_at` no es NOT NULL en el schema (sólo tiene DEFAULT NOW()), así
 *    que el tipo lo refleja y obliga a decidir qué hacer con el nulo.
 */
interface AttemptRow {
  id: number
  subject: string
  mode: 'teorico' | 'practico' | 'mixto'
  topics: string[]
  /** BX5: la tarea de grupo del intento; null en una práctica libre (sin nota). */
  assignment_id: number | null
  /** EQC1.9 · El nombre de la tarea; null en una práctica (o si la tarea ya no está). */
  title: string | null
  /** EQC1.9 · Fue de una tarea que ya no está: la base le borra `assignment_id`, no `attempt_number`. */
  tarea_quitada: boolean
  total_questions: number
  correct_answers: number
  incorrect_answers: number
  score: string
  passed: boolean
  completed_at: Date | null
  /** LS58: `completed_at` con microsegundos (o `infinity`), para armar el cursor; no viaja al cliente. */
  cursor_cuando: string
  /** AK: el intento es de un diagnóstico; al alumno no se le manda cómo le fue. */
  es_diagnostico: boolean
  /** BJ7: el intento es de una materia de «Me preparo solo»; al alumno no se le manda nota. */
  es_autodidacta: boolean
}

/**
 * Los dos agregados que alimentan las tarjetas de resumen de /history viajan
 * con la forma declarada en lib/types.ts (`SubjectModeTotals`, `ReinforceTopic`),
 * que es la que consume el cliente: una sola definición para las dos puntas.
 *
 * Sobre `student_misconceptions.resolved`: desde O2 (22/11/2026) la pone en
 * TRUE la regla de 3 aciertos seguidos (lib/a-reforzar-server.ts, al guardar
 * un intento) o el docente desde la ficha. Los superados viajan aparte, en
 * `dominados`, para "Ya lo dominás".
 */

/** LS58 · Cuántos intentos trae cada página de «Lo que hice». */
const TAMANO_DE_PAGINA = 20

/**
 * El cursor `<completed_at>|<id>` del último intento ya visto. La fecha lleva los microsegundos de la base (la misma clave
 * por la que se ordena) o es `infinity` (un intento sin fecha, que ordena primero). Algo mal formado se ignora (la respuesta
 * es la primera página, como siempre): no es un error de quien pide.
 */
const FECHA_DE_CURSOR = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})(\.\d{1,6})?Z$/
function leerCursor(bruto: string | null): { cuando: string; id: number } | null {
  if (!bruto) return null
  const [cuando, id, ...sobra] = bruto.split('|')
  const numero = Number(id)
  if (sobra.length > 0 || !cuando || !esIdDeLaBase(numero)) return null
  if (cuando === 'infinity') return { cuando, id: numero }
  const m = FECHA_DE_CURSOR.exec(cuando)
  if (!m || Number.isNaN(new Date(`${m[1]}T${m[2]}Z`).getTime())) return null
  return { cuando, id: numero }
}

export async function GET(req: Request) {
  try {
    
    const viewer = await getViewer()
    const userId = viewer && !viewer.isGuest ? viewer.id : null
    
    if (!userId) {
      return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
    }

    // Verificar si el usuario existe (user.id = clerk_id)
    const user = await sql`
      SELECT id FROM users WHERE id = ${userId}
    `
    
    if (user.length === 0) {
      // Usuario no ha completado ningun quiz aun
      return NextResponse.json({ attempts: [], mastery: [] })
    }

    const { searchParams } = new URL(req.url)
    const subjectFilter = searchParams.get('subject')?.trim() || ''
    const modeFilter = searchParams.get('mode')?.trim() || ''
    const createdAfterFilter = searchParams.get('createdAfter')?.trim() || ''

    // LS58: `?antesDe=<completed_at>|<id>` trae los 20 anteriores a ese intento (sólo la lista, sin los agregados). El cursor
    // (`siguiente`) lo arma el servidor con la fecha completa (microsegundos) y es la misma clave del ORDER BY: así dos intentos
    // en el mismo milisegundo no se saltan ni se repiten. Un intento sin fecha (la columna admite NULL) ordena primero
    // (NULLS FIRST, como siempre con DESC) y su cursor es `infinity`. El orden no se toca: sigue usando idx_quiz_attempts_user_completed.
    const cursor = leerCursor(searchParams.get('antesDe'))

    // Obtener intentos de quiz (ultimos 20; se piden 21 para saber si hay más)
    const rawAttempts = (await sql`
      SELECT
        att.id,
        att.assignment_id,
        att.subject,
        att.mode,
        att.topics,
        att.total_questions,
        att.correct_answers,
        att.incorrect_answers,
        att.score,
        att.passed,
        att.completed_at,
        tq.title,
        -- EQC1.9: attempt_number sólo lo llevan los intentos de una tarea; sin assignment_id, la tarea se borró.
        (att.assignment_id IS NULL AND att.attempt_number IS NOT NULL) AS tarea_quitada,
        COALESCE(to_char(att.completed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'infinity') AS cursor_cuando,
        ${esDiagnostico('att', 'tq')} AS es_diagnostico,
        -- BJ7: con la 068 el intento trae materia_personal_id (sólo lo escribe save-result si la materia es personal y del alumno).
        -- Respaldo SIN la columna: se deduce por el nombre de la materia, y sólo si no es de una tarea ni de un grupo. Ese respaldo
        -- falla si el alumno renombra la materia (LS24) o si una práctica libre de /practicar se llama igual.
        -- La columna se lee con to_jsonb para que la consulta funcione igual antes de la 068.
        (CASE WHEN jsonb_exists(to_jsonb(att), 'materia_personal_id') THEN to_jsonb(att) ->> 'materia_personal_id' IS NOT NULL
          ELSE EXISTS (SELECT 1 FROM teacher_programs pp WHERE att.assignment_id IS NULL AND att.classroom_id IS NULL AND pp.user_id = att.user_id AND pp.personal = TRUE AND pp.subject_name = att.subject) END) AS es_autodidacta
      FROM quiz_attempts att
      LEFT JOIN classroom_assignments asg ON asg.id = att.assignment_id
      LEFT JOIN teacher_quizzes tq ON tq.id = asg.teacher_quiz_id
      WHERE att.user_id = ${userId}
        AND (${cursor?.cuando ?? null}::timestamptz IS NULL OR (COALESCE(att.completed_at, 'infinity'::timestamptz), att.id) < (${cursor?.cuando ?? null}::timestamptz, ${cursor?.id ?? null}::int))
      ORDER BY att.completed_at DESC, att.id DESC
      LIMIT 21
    `) as AttemptRow[]
    // LS58: la página son 20; el 21.º sólo dice que hay más. `hayMas` se calcula antes de los filtros de abajo.
    const hayMas = rawAttempts.length > TAMANO_DE_PAGINA
    const ultimaDeLaPagina = rawAttempts[TAMANO_DE_PAGINA - 1]
    const siguiente = hayMas && ultimaDeLaPagina ? `${ultimaDeLaPagina.cursor_cuando}|${ultimaDeLaPagina.id}` : null
    const attempts = rawAttempts.slice(0, TAMANO_DE_PAGINA).map(({ cursor_cuando: _cursor, ...intento }) => intento).filter((attempt) => {
      const matchesSubject = subjectFilter.length === 0 || attempt.subject.toLowerCase().includes(subjectFilter.toLowerCase())
      const matchesMode = modeFilter.length === 0 || attempt.mode === modeFilter
      const createdAfterTime = createdAfterFilter.length > 0 ? new Date(createdAfterFilter).getTime() : Number.NaN
      // `?? 0` conserva el comportamiento previo: `new Date(null)` ya era la época.
      const completedTime = new Date(attempt.completed_at ?? 0).getTime()
      const matchesDate = Number.isNaN(createdAfterTime) || completedTime >= createdAfterTime

      return matchesSubject && matchesMode && matchesDate
    }).map((attempt) => intentoParaElAlumno(attempt))

    // Una página siguiente sólo trae intentos: los agregados de abajo no cambian con el cursor.
    if (cursor) return NextResponse.json({ attempts, hayMas, siguiente })

    // AM12: el dominio por tema sale de los intentos, no de `topic_mastery`
    // (que sólo guardaba los aprobados y nunca escribía `mastered_at`; se retira
    // con la migración 059). La mejor nota de cada tema, cuántas veces se rindió
    // y cuándo fue la última. Los diagnósticos no son una nota y no cuentan (AK).
    // AU6a: la nota de un tema (0 a 10, como `att.score`) sale de las respuestas de
    // ESE tema; un tema sin respuestas corregidas no figura.
    // AU6a: la nota de cada tema sale de SUS respuestas (dominioPorTema), no del intento entero.
    const intentosDeTemas = (await sql`
      SELECT att.id, att.user_id, att.assignment_id, att.subject, att.mode, att.topics,
             att.correct_answers, att.total_questions, att.ungraded_answers, att.completed_at, att.score,
             (SELECT COALESCE(json_agg(json_build_object('t', g.t, 'c', g.c, 'n', g.n, 'p', g.p)), '[]'::json)
                FROM (SELECT q.topic_name AS t, q.is_correct AS c, COUNT(*) AS n,
                             -- EQE2.1: la nota del tema suma puntajes, como la del intento.
                             SUM(CASE WHEN jsonb_typeof(q.answer_payload->'puntaje') = 'number' THEN LEAST(GREATEST((q.answer_payload->>'puntaje')::numeric, 0), 1) ELSE q.is_correct::int END) AS p
                        FROM quiz_answers q WHERE q.quiz_attempt_id = att.id AND q.answer_payload -> 'noCuenta' IS NULL GROUP BY q.topic_name, q.is_correct) g) AS respuestas
      FROM quiz_attempts att
      LEFT JOIN classroom_assignments asg ON asg.id = att.assignment_id
      LEFT JOIN teacher_quizzes tq ON tq.id = asg.teacher_quiz_id
      WHERE att.user_id = ${userId}
        AND NOT ${esDiagnostico('att', 'tq')}
        AND NOT (CASE WHEN jsonb_exists(to_jsonb(att), 'materia_personal_id') THEN to_jsonb(att) ->> 'materia_personal_id' IS NOT NULL
          ELSE EXISTS (SELECT 1 FROM teacher_programs pp WHERE att.assignment_id IS NULL AND att.classroom_id IS NULL AND pp.user_id = att.user_id AND pp.personal = TRUE AND pp.subject_name = att.subject) END)
    `) as Record<string, unknown>[]
    const mastery = dominioPorTema(
      intentosDeTemas.map((f) => ({
        ...intentoDesdeFila(f),
        materia: String(f.subject),
        completadoEl: f.completed_at ? new Date(f.completed_at as string).toISOString() : '',
      })),
    )

    // Sin LIMIT: son los números que van a las tarjetas de resumen. Ver el
    // comentario de SubjectModeTotalsRow.
    const totals = (await sql`
      SELECT
        att.subject,
        att.mode,
        -- AK3: las tareas (con nota) y la práctica (sin tarea) son filas distintas: nunca se promedian juntas.
        (att.assignment_id IS NOT NULL) AS "deTarea",
        -- EQB37.1: «Tareas con nota» no cuenta la que todavía no tiene nada calificado.
        COUNT(*) FILTER (WHERE att.assignment_id IS NULL OR att.total_questions > COALESCE(att.ungraded_answers, 0))::int AS attempts,
        COALESCE(SUM(att.correct_answers), 0)::int             AS correct,
        COALESCE(SUM(att.correct_answers + att.incorrect_answers), 0)::int AS graded
      FROM quiz_attempts att
      LEFT JOIN classroom_assignments asg ON asg.id = att.assignment_id
      LEFT JOIN teacher_quizzes tq ON tq.id = asg.teacher_quiz_id
      WHERE att.user_id = ${userId}
        AND NOT ${esDiagnostico('att', 'tq')}
        AND NOT (CASE WHEN jsonb_exists(to_jsonb(att), 'materia_personal_id') THEN to_jsonb(att) ->> 'materia_personal_id' IS NOT NULL
          ELSE EXISTS (SELECT 1 FROM teacher_programs pp WHERE att.assignment_id IS NULL AND att.classroom_id IS NULL AND pp.user_id = att.user_id AND pp.personal = TRUE AND pp.subject_name = att.subject) END)
      GROUP BY att.subject, att.mode, (att.assignment_id IS NOT NULL)
      ORDER BY att.subject, att.mode, "deTarea"
    `) as SubjectModeTotals[]

    // BK7: las prácticas de «Me preparo solo» no llevan nota y no entran en `totals`; se cuentan aparte para que el resumen no diga 0.
    const practicasPersonales = (await sql`
      SELECT att.subject, COUNT(*)::int AS attempts
      FROM quiz_attempts att
      WHERE att.user_id = ${userId}
        AND att.assignment_id IS NULL
        AND (CASE WHEN jsonb_exists(to_jsonb(att), 'materia_personal_id') THEN to_jsonb(att) ->> 'materia_personal_id' IS NOT NULL
          ELSE EXISTS (SELECT 1 FROM teacher_programs pp WHERE att.classroom_id IS NULL AND pp.user_id = att.user_id AND pp.personal = TRUE AND pp.subject_name = att.subject) END)
      GROUP BY att.subject
    `) as { subject: string; attempts: number }[]

    // AK3: la nota de tareas sale del mejor intento de cada tarea (sin diagnósticos).
    const mejoresDeTareas = (await sql`
      SELECT DISTINCT ON (att.assignment_id)
             att.assignment_id, att.subject, att.mode, att.correct_answers AS correct, att.score AS nota,
             (att.correct_answers + att.incorrect_answers)::int AS graded
      FROM quiz_attempts att
      JOIN classroom_assignments asg ON asg.id = att.assignment_id
      JOIN teacher_quizzes tq ON tq.id = asg.teacher_quiz_id
      WHERE att.user_id = ${userId}
        AND NOT ${esDiagnostico('att', 'tq')}
        AND att.correct_answers + att.incorrect_answers > 0
      ORDER BY att.assignment_id,
               att.score DESC, att.correct_answers DESC
    `) as (MejorDeTarea & { assignment_id: number | string })[]

    // EQB40.1b: lo pendiente que puede cambiar la nota de cada tarea, de los intentos ya leídos para los temas.
    const porTarea = new Map<number, { correctas: number; calificadas: number; sinCalificar: number; nota?: number }[]>()
    const datosDeTarea = new Map<number, Pick<MejorDeTarea, 'subject' | 'mode'>>()
    for (const f of intentosDeTemas) {
      if (f.assignment_id === null || f.assignment_id === undefined) continue
      const sinCalificar = Number(f.ungraded_answers ?? 0)
      const clave = Number(f.assignment_id)
      datosDeTarea.set(clave, { subject: String(f.subject), mode: f.mode as MejorDeTarea['mode'] })
      porTarea.set(clave, [...(porTarea.get(clave) ?? []), { correctas: Number(f.correct_answers), calificadas: Number(f.total_questions) - sinCalificar, sinCalificar, ...(f.score === null || f.score === undefined ? {} : { nota: Number(f.score) }) }])
    }
    // El driver entrega `score` como texto.
    const mejoresConPendientes = mejoresDeTareas.map((fila) => {
      const m = fila.nota === undefined || fila.nota === null ? fila : { ...fila, nota: Number(fila.nota) }
      const faltan = pendientesQueCambian(porTarea.get(Number(m.assignment_id)) ?? [])
      return faltan > 0 ? { ...m, porCorregir: faltan } : m
    })
    // L8-0a: la tarea con todo sin corregir no tiene mejor intento, pero al corregirla entra al promedio. Viaja con
    // `graded: 0`, que no suma a ninguna nota, solo para contar lo pendiente.
    const conMejor = new Set(mejoresDeTareas.map((m) => Number(m.assignment_id)))
    for (const [clave, intentos] of porTarea) {
      const datos = datosDeTarea.get(clave)
      if (conMejor.has(clave) || !datos) continue
      const faltan = pendientesQueCambian(intentos)
      if (faltan > 0) mejoresConPendientes.push({ assignment_id: clave, ...datos, correct: 0, graded: 0, porCorregir: faltan })
    }

    const reinforce = (await sql`
      SELECT DISTINCT subject, topic_id AS "topicId"
      FROM student_misconceptions
      WHERE user_id = ${userId} AND resolved = FALSE
    `) as ReinforceTopic[]

    // O2: lo superado, sin lo que volvió a fallarse después. Sin la 031 no
    // hay `resolved_at`: se lista sin fecha.
    const pendientesClave = new Set(reinforce.map((r) => `${r.subject}|${r.topicId}`))
    const dominados = (await leerDominados(userId)).filter((d) => !pendientesClave.has(`${d.materia}|${d.topicId}`))

    // P7: "A reforzar" de la base (la misma función que la ficha del docente).
    const aReforzar = await temasAReforzar(userId)

    return NextResponse.json({
      attempts,
      hayMas,
      siguiente,
      mastery,
      totals,
      practicasPersonales,
      mejoresDeTareas: mejoresConPendientes,
      reinforce,
      aReforzar,
      dominados: dominados.map(({ materia, tema, superadoEl }) => ({ materia, tema, superadoEl })),
    })

  } catch (error) {
    console.error('[v0] Error fetching history:', errorParaLog(error))
    console.error('[v0] Error details:', error instanceof Error ? error.message : String(error))
    console.error('[v0] Error stack:', error instanceof Error ? error.stack : 'No stack')
    return NextResponse.json(
      { error: ERRORES_API.noPudimosCargarTuHistorialProba },
      { status: 500 }
    )
  }
}

async function leerDominados(userId: string): Promise<{ materia: string; topicId: string; tema: string; superadoEl: string | null }[]> {
  type Fila = { subject: string; topic_id: string; topic_name: string; resolved_at?: string | Date | null }
  let filas: Fila[]
  try {
    filas = (await sql`
      SELECT DISTINCT ON (subject, topic_id) subject, topic_id, topic_name, resolved_at
      FROM student_misconceptions
      WHERE user_id = ${userId} AND resolved = TRUE
      ORDER BY subject, topic_id, resolved_at DESC NULLS LAST
      LIMIT 50
    `) as Fila[]
  } catch (error) {
    if ((error as { code?: string })?.code !== '42703') throw error
    filas = (await sql`
      SELECT DISTINCT subject, topic_id, topic_name FROM student_misconceptions
      WHERE user_id = ${userId} AND resolved = TRUE
      LIMIT 50
    `) as Fila[]
  }
  return filas.map((f) => ({
    materia: f.subject,
    topicId: f.topic_id,
    tema: f.topic_name,
    superadoEl: f.resolved_at ? new Date(f.resolved_at).toISOString() : null,
  }))
}
