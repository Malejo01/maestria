import { sql } from '@/lib/db'
import { destinatarioDeFila, visibleParaAlumno } from '@/lib/destinatario'
import { conDestinatarios } from '@/lib/destinatarios-server'
import { estadoDeCuestionario } from '@/lib/diagnostico-alumnos'
import { lecturaParaElAlumno, puedeVerSuResultado, type LecturaParaElAlumno } from '@/lib/diagnostico-para-el-alumno'
import { marcasDeLaApp, preguntasDelCuestionario, resultadoPorTema, type ResultadoDeTema } from '@/lib/diagnostico-resultados'

/**
 * AO2 · El resultado del diagnóstico para el PROPIO alumno. Todo se resuelve
 * con el id del viewer: la tarea tiene que ser de un grupo donde es miembro
 * activo y visible para él (L0), y los intentos que se leen, suyos.
 *
 * ANTES del cierre no se lee ningún intento ni ninguna respuesta: la
 * respuesta es `{ estado: 'abierto' }` y nada más.
 */

type Fila = Record<string, unknown>

export type ResultadoParaElAlumno =
  | { estado: 'no_es_tuyo' }
  | { estado: 'abierto' }
  | ({ estado: 'cerrado' } & LecturaParaElAlumno)

export async function leerResultadoParaElAlumno(userId: string, asignacionId: number, ahora: Date = new Date()): Promise<ResultadoParaElAlumno> {
  const propias = (await sql`
    SELECT a.id, a.classroom_id, q.diagnostico_id,
           to_jsonb(a) ->> 'solo_user_id' AS solo_user_id,
           to_jsonb(a) ->> 'solo_invitacion_id' AS solo_invitacion_id
    FROM classroom_assignments a
    JOIN classroom_members m ON m.classroom_id = a.classroom_id AND m.user_id = ${userId} AND m.status = 'active'
    JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
    WHERE a.id = ${asignacionId} AND q.tipo = 'diagnostico' AND q.diagnostico_id IS NOT NULL
    LIMIT 1
  `) as Fila[]
  if (!propias[0]) return { estado: 'no_es_tuyo' }
  const [tarea] = await conDestinatarios([propias[0]])
  if (!visibleParaAlumno(destinatarioDeFila(tarea as Record<string, unknown>), userId)) return { estado: 'no_es_tuyo' }

  // Todas las asignaciones de ese diagnóstico en ese grupo: el diagnóstico está cerrado según ellas.
  const hermanas = (await sql`
    SELECT a.id AS assignment_id, a.due_at, q.id,
           COALESCE((SELECT jsonb_agg(jsonb_build_object('id', p -> 'id', 'topic', p -> 'topic', 'topicName', p -> 'topicName') ORDER BY n)
             FROM jsonb_array_elements(CASE WHEN jsonb_typeof(q.questions) = 'array' THEN q.questions ELSE '[]'::jsonb END) WITH ORDINALITY AS e(p, n)), '[]'::jsonb) AS questions,
           q.selected_topics
    FROM classroom_assignments a
    JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
    WHERE a.classroom_id = ${Number(tarea.classroom_id)} AND q.diagnostico_id = ${Number(tarea.diagnostico_id)}
    ORDER BY q.id ASC
  `) as Fila[]
  const estados = hermanas.map((h) =>
    estadoDeCuestionario({ asignado: true, venceEl: h.due_at ? new Date(h.due_at as string) : null }, ahora),
  )
  if (!puedeVerSuResultado(estados)) return { estado: 'abierto' }

  const asignaciones = hermanas.map((h) => Number(h.assignment_id))
  const intentos = (await sql`
    SELECT DISTINCT ON (assignment_id) id, assignment_id
    FROM quiz_attempts
    WHERE user_id = ${userId} AND assignment_id = ANY(${asignaciones})
    ORDER BY assignment_id, completed_at DESC
  `) as Fila[]
  const intentoIds = intentos.map((i) => Number(i.id))
  const respuestas = intentoIds.length
    ? ((await sql`
        SELECT quiz_attempt_id, question_index, question_id, is_correct
        FROM quiz_answers WHERE quiz_attempt_id = ANY(${intentoIds})
      `) as Fila[])
    : []

  const temas: ResultadoDeTema[] = []
  for (const h of hermanas) {
    const intento = intentos.find((i) => Number(i.assignment_id) === Number(h.assignment_id))
    if (!intento) continue
    const temasDelQuiz = (Array.isArray(h.selected_topics) ? h.selected_topics : []) as { id: string; name: string }[]
    const preguntas = preguntasDelCuestionario(Array.isArray(h.questions) ? h.questions : [], temasDelQuiz)
    const marcas = marcasDeLaApp(
      preguntas,
      respuestas
        .filter((r) => Number(r.quiz_attempt_id) === Number(intento.id))
        .map((r) => ({
          questionId: String(r.question_id ?? ''),
          questionIndex: Number(r.question_index),
          isCorrect: r.is_correct === null ? null : Boolean(r.is_correct),
        })),
    )
    temas.push(...resultadoPorTema(preguntas, marcas, () => null))
  }
  return { estado: 'cerrado', ...lecturaParaElAlumno(temas) }
}
