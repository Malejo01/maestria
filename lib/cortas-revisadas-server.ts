import { sql } from '@/lib/db'
import {
  estadoDeLaCorta,
  leerCorreccionIa,
  leerMarcaDelDocente,
  payloadRevisado,
  recalcularIntentoRevisado,
  valeComoAcierto,
  type CorreccionIa,
  type EstadoDeLaCorta,
  type MarcaDelDocente,
  type Valoracion,
} from '@/lib/cortas-revisadas'

/**
 * BO3 · Las respuestas cortas de las tareas de la docente que corrigió la IA (o que quedaron sin corregir): verlas,
 * cambiarles la corrección y recalcular el intento. Sin migración: la marca de la docente y lo que dijo la IA van en
 * `answer_payload`. Solo se ven las de grupos de la docente (`classrooms.teacher_id`, BL1).
 *
 * Lo que se recalcula al revisar: `quiz_answers.is_correct` y la cuenta del intento (`correct_answers`,
 * `incorrect_answers`, `ungraded_answers`, `score`, `passed`). El informe de la tarea, el diagnóstico y «Cómo le va en
 * cada tema» leen esas dos tablas en vivo, así que se actualizan solos. `student_misconceptions` (los errores
 * detectados al entregar) no se toca.
 */

export interface CortaParaRevisar {
  respuestaId: number
  intentoId: number
  alumno: string
  grupo: string
  tarea: string
  consigna: string
  respuesta: string
  aceptadas: string[]
  estado: Exclude<EstadoDeLaCorta, 'sola'>
  /** Lo que dijo la IA y su motivo (`null` si es de antes de guardarlo o si no corrigió). */
  ia: CorreccionIa | null
  /** Lo que vale hoy en la nota: `null` si quedó sin calificar. */
  correcta: boolean | null
  marca: MarcaDelDocente | null
  respondidaEl: string
}

type Fila = Record<string, unknown>

const TOPE = 200

/** Las cortas de la docente que valen una mirada (todas, o una). */
async function filas(teacherId: string, respuestaId?: number): Promise<Fila[]> {
  return (await sql`
    SELECT a.id AS respuesta_id, a.question_text, a.answer_payload, a.is_correct, a.created_at,
           att.id AS intento_id, att.user_id,
           COALESCE(m.display_name, u.name, 'Alumno') AS alumno, c.name AS grupo, q.title
    FROM quiz_answers a
    JOIN quiz_attempts att ON att.id = a.quiz_attempt_id
    JOIN classrooms c ON c.id = att.classroom_id AND c.teacher_id = ${teacherId}
    JOIN classroom_assignments asg ON asg.id = att.assignment_id
    JOIN teacher_quizzes q ON q.id = asg.teacher_quiz_id
    LEFT JOIN classroom_members m ON m.classroom_id = c.id AND m.user_id = att.user_id
    LEFT JOIN users u ON u.id = att.user_id
    WHERE a.question_type = 'short_answer'
      AND a.answer_payload ->> 'tipo' IS NULL
      AND (a.is_correct IS NOT TRUE OR a.answer_payload ? 'correccionIa' OR a.answer_payload ? 'corregidaPorDocente')
      AND (${respuestaId ?? null}::int IS NULL OR a.id = ${respuestaId ?? null}::int)
    ORDER BY a.created_at DESC
    LIMIT ${respuestaId ? 1 : TOPE}
  `) as Fila[]
}

function armar(f: Fila): CortaParaRevisar | null {
  const payload = (f.answer_payload ?? {}) as { selectedText?: unknown; acceptedAnswers?: unknown }
  const correcta = typeof f.is_correct === 'boolean' ? f.is_correct : null
  const estado = estadoDeLaCorta(payload, correcta)
  if (estado === 'sola') return null
  return {
    respuestaId: Number(f.respuesta_id),
    intentoId: Number(f.intento_id),
    alumno: String(f.alumno),
    grupo: String(f.grupo),
    tarea: String(f.title),
    consigna: String(f.question_text ?? ''),
    respuesta: typeof payload.selectedText === 'string' ? payload.selectedText : '',
    aceptadas: Array.isArray(payload.acceptedAnswers) ? payload.acceptedAnswers.filter((x): x is string => typeof x === 'string') : [],
    estado,
    ia: leerCorreccionIa(payload),
    correcta,
    marca: leerMarcaDelDocente(payload),
    respondidaEl: new Date(f.created_at as string).toISOString(),
  }
}

/** Las cortas por mirar: primero las que esperan (IA o sin calificar), después las ya revisadas. */
export async function cortasParaRevisar(teacherId: string): Promise<CortaParaRevisar[]> {
  const lista = (await filas(teacherId)).map(armar).filter((c): c is CortaParaRevisar => c !== null)
  const pendientes = lista.filter((c) => c.estado !== 'revisada')
  return [...pendientes, ...lista.filter((c) => c.estado === 'revisada')]
}

/**
 * Cuántas esperan revisión (para «Hoy»): las que corrigió la IA con la marca nueva y las que quedaron sin calificar,
 * sin revisar. No cuenta las de antes de BO3 que solo quedaron incorrectas (esas se ven en la lista, pero no avisan).
 */
export async function contarCortasParaRevisar(teacherId: string): Promise<number> {
  const [fila] = (await sql`
    SELECT COUNT(*)::int AS n
    FROM quiz_answers a
    JOIN quiz_attempts att ON att.id = a.quiz_attempt_id
    JOIN classrooms c ON c.id = att.classroom_id AND c.teacher_id = ${teacherId}
    JOIN classroom_assignments asg ON asg.id = att.assignment_id
    WHERE a.question_type = 'short_answer'
      AND a.answer_payload ->> 'tipo' IS NULL
      AND NOT (a.answer_payload ? 'corregidaPorDocente')
      AND (a.is_correct IS NULL OR (a.is_correct IS FALSE AND a.answer_payload ? 'correccionIa'))
  `) as Fila[]
  return Number(fila?.n ?? 0)
}

/** Una, solo si es de un grupo de la docente. */
export async function cortaDeLaDocente(teacherId: string, respuestaId: number): Promise<CortaParaRevisar | null> {
  const [f] = await filas(teacherId, respuestaId)
  return f ? armar(f) : null
}

/**
 * Aplica la revisión: la respuesta (`is_correct` y la marca en el payload) y la cuenta del intento. Se puede repetir
 * o cambiar: siempre queda lo último. Las dos escrituras (respuesta e intento) van en una transacción.
 */
export async function revisarCorta(
  teacherId: string,
  corta: CortaParaRevisar,
  valoracion: Valoracion,
  nota: string | null,
  ahora: Date = new Date(),
): Promise<{ correcta: boolean; nota: number; aprobado: boolean }> {
  const [actual] = (await sql`
    SELECT a.answer_payload, a.is_correct
    FROM quiz_answers a
    JOIN quiz_attempts att ON att.id = a.quiz_attempt_id
    JOIN classrooms c ON c.id = att.classroom_id AND c.teacher_id = ${teacherId}
    JOIN classroom_assignments asg ON asg.id = att.assignment_id
    WHERE a.id = ${corta.respuestaId}
  `) as Fila[]
  // Defensa en profundidad: aunque quien llama ya verificó, no se escribe nada de una respuesta que no es de la docente.
  if (!actual) throw new Error('La respuesta no es de un grupo de esta docente')
  const correcta = valeComoAcierto(valoracion)
  const payload = payloadRevisado(actual.answer_payload, valoracion, nota, ahora)
  const [c] = (await sql`
    SELECT att.total_questions,
           (SELECT COUNT(*) FILTER (WHERE x.is_correct IS TRUE)::int FROM quiz_answers x WHERE x.quiz_attempt_id = att.id) AS bien,
           (SELECT COUNT(*) FILTER (WHERE x.is_correct IS NULL)::int FROM quiz_answers x WHERE x.quiz_attempt_id = att.id) AS sin,
           (SELECT COUNT(*)::int FROM quiz_answers x WHERE x.quiz_attempt_id = att.id) AS filas
    FROM quiz_attempts att
    WHERE att.id = ${corta.intentoId}
  `) as { total_questions: number | null; bien: number; sin: number; filas: number }[]
  // La cuenta con lo que va a quedar: lo de ahora menos lo que valía esta respuesta, más lo que vale después de revisarla.
  const eraAcierto = actual.is_correct === true ? 1 : 0
  const eraSinCalificar = actual.is_correct === null ? 1 : 0
  const cuenta = recalcularIntentoRevisado({
    total: Math.max(Number(c.total_questions ?? 0), Number(c.filas)),
    correctas: Number(c.bien) - eraAcierto + (correcta ? 1 : 0),
    sinCalificar: Number(c.sin) - eraSinCalificar,
  })
  // Las dos escrituras juntas: o quedan las dos o ninguna.
  await sql.transaction([
    sql`
      UPDATE quiz_answers SET is_correct = ${correcta}, answer_payload = ${JSON.stringify(payload)}::jsonb
      WHERE id = ${corta.respuestaId}
        AND EXISTS (SELECT 1 FROM quiz_attempts att JOIN classrooms c ON c.id = att.classroom_id AND c.teacher_id = ${teacherId} WHERE att.id = quiz_answers.quiz_attempt_id)
    `,
    sql`
      UPDATE quiz_attempts
      SET correct_answers = ${cuenta.correctas}, incorrect_answers = ${cuenta.incorrectas}, ungraded_answers = ${cuenta.sinCalificar},
          score = ${cuenta.nota}, passed = ${cuenta.aprobado}
      WHERE id = ${corta.intentoId}
        AND EXISTS (SELECT 1 FROM classrooms c WHERE c.id = quiz_attempts.classroom_id AND c.teacher_id = ${teacherId})
    `,
  ])
  return { correcta, nota: cuenta.nota, aprobado: cuenta.aprobado }
}
