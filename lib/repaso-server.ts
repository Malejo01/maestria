import { fechaDeColumna } from '@/lib/fecha-de-columna'
import { esDiagnostico } from '@/lib/fue-diagnostico-sql'
import { sql } from '@/lib/db'
import { diasHastaElExamen } from '@/lib/autodidacta'
import { conDestinatarios } from '@/lib/destinatarios-server'
import { conIntentosDeMas } from '@/lib/intentos-de-mas-server'
import {
  candidatasParaRepasar,
  cuestionariosRindibles,
  elegirParaRepasar,
  MAX_PREGUNTAS_REPASO,
  practicoHace,
  preguntaDesdeFila,
  VENTANA_DIAS_REPASO,
  type FilaGuardada,
  type FilaLiviana,
  type TareaDelAlumno,
} from '@/lib/repaso'
import type { Question } from '@/lib/types'
import { captureRouteFailure } from '@/lib/observability'

/**
 * Ronda X · X2 — Lo guardado del alumno para el repaso espaciado.
 *
 * No entra lo de una tarea que todavía se puede hacer: repasar sus preguntas
 * sería ver las respuestas antes de rendirla. De una tarea, sólo lo de las que
 * ya vencieron (las sin fecha de cierre quedan afuera: decisión conservadora).
 */
/**
 * LS294b · De un cuestionario cuya tarea venció en un grupo tampoco se repasa si el alumno todavía lo
 * puede rendir en otra tarea de cualquiera de sus grupos (la misma regla de «disponible»). Si no se
 * puede averiguar (null), se deja afuera todo lo que viene de una tarea.
 */
async function quizzesRindibles(userId: string, quizIds: number[], ahora: Date): Promise<Set<number> | null> {
  if (quizIds.length === 0) return new Set()
  try {
    const filas = (await sql`
      SELECT a.id, a.teacher_quiz_id, a.opens_at, a.due_at, a.max_attempts, c.status AS classroom_status,
             to_jsonb(a) ->> 'solo_user_id'       AS solo_user_id,
             to_jsonb(a) ->> 'solo_invitacion_id' AS solo_invitacion_id,
             (SELECT COUNT(*)::int FROM quiz_attempts qa WHERE qa.assignment_id = a.id AND qa.user_id = ${userId}) AS intentos_usados
      FROM classroom_assignments a
      JOIN classrooms c ON c.id = a.classroom_id
      JOIN classroom_members m ON m.classroom_id = c.id AND m.user_id = ${userId} AND m.status = 'active'
      WHERE a.teacher_quiz_id = ANY(${quizIds})
    `) as Record<string, any>[] // eslint-disable-line @typescript-eslint/no-explicit-any -- la fila SQL llega sin tipo y se lee campo por campo; tiparla obliga a reescribir su consumo
    const conLista = await conIntentosDeMas(await conDestinatarios(filas), userId)
    const tareas: TareaDelAlumno[] = conLista.map((f) => ({
      fila: f,
      teacherQuizId: Number(f.teacher_quiz_id),
      opensAt: f.opens_at ? new Date(f.opens_at).toISOString() : null,
      dueAt: f.due_at ? new Date(f.due_at).toISOString() : null,
      maxAttempts: f.max_attempts === null || f.max_attempts === undefined ? null : Number(f.max_attempts),
      intentosUsados: Number(f.intentos_usados ?? 0),
      classroomStatus: f.classroom_status === 'closed' ? 'closed' : 'open',
    }))
    return cuestionariosRindibles(tareas, userId, ahora)
  } catch (error) {
    // null deja afuera todo lo que viene de una tarea (conservador): LS318, y se avisa para que no quede un repaso vacío sin causa.
    captureRouteFailure(error, { endpoint: 'lib/repaso-server', operation: 'quizzesRindibles' })
    return null
  }
}

async function filasDelAlumno(userId: string, ahora = new Date()): Promise<FilaGuardada[]> {
  const filas = (await sql`
    SELECT a.question_id, a.question_text, a.question_type, a.options, a.correct_answer, a.answer_payload, a.is_correct,
           a.explanation, a.topic_name, COALESCE(t.completed_at, a.created_at) AS el, t.subject AS materia,
           asg.teacher_quiz_id AS quiz_id
    FROM quiz_answers a
    JOIN quiz_attempts t ON t.id = a.quiz_attempt_id
    LEFT JOIN classroom_assignments asg ON asg.id = t.assignment_id
    LEFT JOIN teacher_quizzes tq ON tq.id = asg.teacher_quiz_id
    WHERE t.user_id = ${userId}
      AND a.answer_payload -> 'noCuenta' IS NULL
      -- AK: las preguntas de un diagnóstico no se repasan: traerían qué respondió bien y la respuesta correcta.
      AND NOT ${esDiagnostico('t', 'tq')}
      AND a.created_at > NOW() - make_interval(days => ${VENTANA_DIAS_REPASO})
      AND (t.assignment_id IS NULL OR (asg.due_at IS NOT NULL AND asg.due_at < NOW()))
    ORDER BY a.created_at DESC
    LIMIT 3000
  `) as (Omit<FilaGuardada, 'el'> & { el: string | Date; quiz_id?: number | null })[]
  return (await sinLoRindible(userId, filas, ahora)).map(({ quiz_id: _quiz, ...f }) => ({ ...f, el: new Date(f.el).toISOString(), materia: String(f.materia ?? '') }))
}

/** LS294b · Saca lo que viene de un cuestionario que el alumno todavía puede rendir (o si no se puede averiguar, todo lo de una tarea). */
async function sinLoRindible<F extends { quiz_id?: number | null }>(userId: string, filas: F[], ahora: Date): Promise<F[]> {
  const quizIds = [...new Set(filas.map((f) => f.quiz_id).filter((q): q is number => q !== null && q !== undefined).map(Number))]
  const rindibles = await quizzesRindibles(userId, quizIds, ahora)
  return filas.filter((f) => f.quiz_id === null || f.quiz_id === undefined || (rindibles !== null && !rindibles.has(Number(f.quiz_id))))
}

/** Lo que toca repasar hoy (de todo, o de una materia del autodidacta). */
export async function paraRepasarHoy(userId: string, materia?: string, ahora = new Date()): Promise<Question[]> {
  // CI5: las dos lecturas no dependen una de otra; en paralelo, la materia (que ahora la lee en el servidor) no suma dos esperas.
  const [diasAlExamen, filas] = await Promise.all([materia ? diasAlExamenDeLaMateria(userId, materia, ahora) : Promise.resolve(null), filasDelAlumno(userId, ahora)])
  return elegirParaRepasar(filas, ahora, { materia, diasAlExamen })
}

/**
 * BK3 · Los días que faltan al examen de la materia personal con ese nombre (para comprimir el repaso en la
 * semana del final). null si no hay fecha o no se puede leer: el repaso sigue con los intervalos de siempre.
 */
async function diasAlExamenDeLaMateria(userId: string, materia: string, ahora: Date): Promise<number | null> {
  try {
    const [f] = (await sql`
      SELECT fecha_examen FROM teacher_programs
      WHERE user_id = ${userId} AND subject_name = ${materia} AND personal = TRUE AND status = 'active' AND fecha_examen IS NOT NULL
      ORDER BY id DESC LIMIT 1
    `) as { fecha_examen: string | Date | null }[]
    return fechaDeColumna(f?.fecha_examen) ? diasHastaElExamen(ahora, fechaDeColumna(f?.fecha_examen) as string) : null
  } catch {
    return null
  }
}

/**
 * CW4 · Cuántas preguntas toca repasar hoy en cada una de estas materias (por nombre), leyendo las filas del alumno UNA vez.
 * Sin fecha de examen (el portal no la tiene). Sin materias no consulta.
 */
export async function cuantasParaRepasar(userId: string, materias: string[], ahora = new Date()): Promise<Map<string, number>> {
  const cuantas = new Map<string, number>()
  const nombres = [...new Set(materias)]
  if (nombres.length === 0) return cuantas
  const filas = await filasDelAlumno(userId, ahora)
  for (const materia of nombres) cuantas.set(materia, elegirParaRepasar(filas, ahora, { materia }).length)
  return cuantas
}

/** Para la campanita: cuántas tocan hoy, y si practicó en la última semana. */
export async function repasoParaAvisar(userId: string, ahora = new Date()): Promise<{ cuantas: number; practicoEnLaSemana: boolean }> {
  const filas = await filasLivianasDelAlumno(userId, ahora)
  const candidatas = candidatasParaRepasar(filas, ahora)
  const [cuantas] = await cuantasSeArman([candidatas.map((f) => f.id)])
  return { cuantas, practicoEnLaSemana: practicoHace(filas, ahora) }
}

/**
 * EQD2.5 · Lo mismo por materia (por nombre), con una sola lectura de los intentos: los números de la portada del instituto
 * (`cuantasParaRepasar`) sin traer las filas completas, porque la campanita se pide en cada carga.
 */
export async function repasoPorMateriaParaAvisar(userId: string, materias: string[], ahora = new Date()): Promise<{ cuantas: Map<string, number>; practicoEnLaSemana: boolean }> {
  const nombres = [...new Set(materias)]
  if (nombres.length === 0) return { cuantas: new Map(), practicoEnLaSemana: false }
  const filas = await filasLivianasDelAlumno(userId, ahora)
  const practicoEnLaSemana = practicoHace(filas, ahora)
  const porMateria = await cuantasSeArman(nombres.map((materia) => candidatasParaRepasar(filas, ahora, { materia }).map((f) => f.id)))
  return { cuantas: new Map(nombres.map((nombre, i) => [nombre, porMateria[i]])), practicoEnLaSemana }
}

/**
 * LS315 (P5) · Las mismas filas que `filasDelAlumno` (la misma ventana, la misma regla de diagnósticos y de tareas
 * vigentes) pero sólo con lo que hace falta para decidir qué toca: sin opciones, respuesta correcta, explicación ni
 * payload. Si cambia el WHERE de una, cambia el de la otra (lo cuida lib/repaso-server.test.ts).
 */
async function filasLivianasDelAlumno(userId: string, ahora: Date): Promise<(FilaLiviana & { id: number })[]> {
  const filas = (await sql`
    SELECT a.id, a.question_text, a.is_correct, COALESCE(t.completed_at, a.created_at) AS el, t.subject AS materia,
           asg.teacher_quiz_id AS quiz_id
    FROM quiz_answers a
    JOIN quiz_attempts t ON t.id = a.quiz_attempt_id
    LEFT JOIN classroom_assignments asg ON asg.id = t.assignment_id
    LEFT JOIN teacher_quizzes tq ON tq.id = asg.teacher_quiz_id
    WHERE t.user_id = ${userId}
      AND a.answer_payload -> 'noCuenta' IS NULL
      -- AK: las preguntas de un diagnóstico no se repasan: traerían qué respondió bien y la respuesta correcta.
      AND NOT ${esDiagnostico('t', 'tq')}
      AND a.created_at > NOW() - make_interval(days => ${VENTANA_DIAS_REPASO})
      AND (t.assignment_id IS NULL OR (asg.due_at IS NOT NULL AND asg.due_at < NOW()))
    ORDER BY a.created_at DESC
    LIMIT 3000
  `) as { id: number; question_text: string; is_correct: boolean | null; el: string | Date; materia: string | null; quiz_id?: number | null }[]
  return (await sinLoRindible(userId, filas, ahora)).map(({ quiz_id: _quiz, ...f }) => ({ ...f, el: new Date(f.el).toISOString(), materia: String(f.materia ?? '') }))
}

/** De las filas elegidas en cada grupo, cuántas se pueden armar como pregunta (hasta el máximo del repaso). Sin elegidas, no hay segunda consulta. */
async function cuantasSeArman(grupos: number[][]): Promise<number[]> {
  const ids = grupos.flat()
  if (ids.length === 0) return grupos.map(() => 0)
  const filas = (await sql`
    SELECT a.id, a.question_id, a.question_text, a.question_type, a.options, a.correct_answer, a.answer_payload, a.is_correct,
           a.explanation, a.topic_name
    FROM quiz_answers a
    WHERE a.id = ANY(${ids})
  `) as (Omit<FilaGuardada, 'el' | 'materia'> & { id: number })[]
  const porId = new Map(filas.map((f) => [Number(f.id), f]))
  return grupos.map((grupo) => {
    let armables = 0
    for (const id of grupo) {
      const f = porId.get(Number(id))
      if (f && preguntaDesdeFila({ ...f, el: '', materia: '' }) !== null) armables++
      if (armables >= MAX_PREGUNTAS_REPASO) break
    }
    return armables
  })
}
