import { sql } from '@/lib/db'
import { armarTemas, conMateriaSiHaceFalta, intentoDesdeFila, temaMasFlojoDe, temasDeIntentos } from '@/lib/alumnos-docente'
import type { Evidencia } from '@/lib/evidencia-del-muro'

type Fila = Record<string, unknown>

/**
 * AB6 · Lo que practicaron los alumnos del docente en sus grupos abiertos (sin
 * contarlo a él ni a los grupos de ejemplo): cuántos, cuántos ejercicios,
 * desde cuándo y el tema más flojo de todos juntos, con el mismo criterio de
 * la ficha (`temaMasFlojoDe`: «flojo» pide 5 respuestas corregidas). Sólo lee.
 * AU6a: el acierto de cada tema sale de las respuestas (`temasDeIntentos`).
 */
export async function leerEvidencia(teacherId: string): Promise<Evidencia> {
  const [totales, intentos] = await Promise.all([
    sql`
      SELECT COUNT(DISTINCT att.user_id)::int AS alumnos,
             COALESCE(SUM(att.total_questions), 0)::int AS ejercicios,
             MIN(att.completed_at) AS desde
      FROM quiz_attempts att
      JOIN classrooms c ON c.id = att.classroom_id
      WHERE c.teacher_id = ${teacherId} AND c.status = 'open' AND att.user_id <> ${teacherId}
        AND COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) = false
    ` as unknown as Promise<Fila[]>,
    sql`
      SELECT att.id, att.user_id, att.assignment_id, att.topics,
             att.correct_answers, att.total_questions, att.ungraded_answers,
             to_char(att.completed_at AT TIME ZONE 'America/Argentina/Buenos_Aires', 'YYYY-MM-DD') AS dia,
             p.subject_name AS materia_nombre,
             (SELECT COALESCE(json_agg(json_build_object('t', g.t, 'c', g.c, 'n', g.n)), '[]'::json)
                FROM (SELECT q.topic_name AS t, q.is_correct AS c, COUNT(*) AS n FROM quiz_answers q WHERE q.quiz_attempt_id = att.id AND q.answer_payload -> 'noCuenta' IS NULL GROUP BY q.topic_name, q.is_correct) g) AS respuestas
      FROM quiz_attempts att
      JOIN classrooms c ON c.id = att.classroom_id
      LEFT JOIN teacher_programs p ON p.id = c.teacher_program_id
      WHERE c.teacher_id = ${teacherId} AND c.status = 'open' AND att.user_id <> ${teacherId}
        AND COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) = false
    ` as unknown as Promise<Fila[]>,
  ])
  const fila = totales[0] ?? {}
  // Todos juntos: un solo "alumno" para sumar cada tema entre todos.
  const juntos = temasDeIntentos(intentos.map((f) => ({ ...intentoDesdeFila(f), userId: 'todos' })))
  // EQD1.3: el mismo tema de dos materias no se suma; la materia se dice solo si hay más de una.
  const flojo = temaMasFlojoDe(conMateriaSiHaceFalta(armarTemas(juntos.get('todos') ?? []), []))
  return {
    alumnos: Number(fila.alumnos ?? 0),
    ejercicios: Number(fila.ejercicios ?? 0),
    desde: fila.desde ? new Date(fila.desde as string).toISOString() : null,
    temaMasFlojo: flojo?.tema ?? null,
    ...(flojo?.materia ? { temaMasFlojoMateria: flojo.materia } : {}),
  }
}
