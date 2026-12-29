import { esDiagnostico } from '@/lib/fue-diagnostico-sql'
import { sql } from '@/lib/db'
import { intentoDesdeFila } from '@/lib/alumnos-docente'
import { progresoPorTema, type TemaDelProgreso } from '@/lib/progreso-del-alumno'
import type { IntentoParaTemas } from '@/lib/alumnos-docente'

/**
 * AZ2 · Los temas de UN alumno, con la misma regla que ve su docente. Sólo
 * lee sus intentos (`userId` sale de la sesión, nunca de un parámetro); los
 * diagnósticos no cuentan, como en «Lo que hice».
 */
/** Los intentos del alumno (acotados) con lo necesario para repartirlos entre sus temas. */
export async function leerIntentosDelAlumno(userId: string): Promise<(IntentoParaTemas & { materia: string; grupoId: number | null })[]> {
  const filas = (await sql`
    SELECT att.id, att.user_id, att.assignment_id, att.subject, att.topics,
           COALESCE(asg.classroom_id, att.classroom_id) AS grupo_id,
           att.correct_answers, att.total_questions, att.ungraded_answers,
           to_char(att.completed_at AT TIME ZONE 'America/Argentina/Buenos_Aires', 'YYYY-MM-DD') AS dia,
           (SELECT COALESCE(json_agg(json_build_object('t', g.t, 'c', g.c, 'n', g.n)), '[]'::json)
                FROM (SELECT q.topic_name AS t, q.is_correct AS c, COUNT(*) AS n FROM quiz_answers q WHERE q.quiz_attempt_id = att.id AND q.answer_payload -> 'noCuenta' IS NULL GROUP BY q.topic_name, q.is_correct) g) AS respuestas
    FROM quiz_attempts att
    LEFT JOIN classroom_assignments asg ON asg.id = att.assignment_id
    LEFT JOIN teacher_quizzes tq ON tq.id = asg.teacher_quiz_id
    WHERE att.user_id = ${userId}
      AND NOT ${esDiagnostico('att', 'tq')}
      -- Acotado: lo reciente es lo que dice cómo le va hoy, y la lectura no crece sin techo.
      AND att.completed_at >= NOW() - INTERVAL '90 days'
    ORDER BY att.completed_at DESC
    LIMIT 200
  `) as Record<string, unknown>[]
  return filas.map((f) => ({ ...intentoDesdeFila(f), materia: String(f.subject ?? ''), grupoId: f.grupo_id == null ? null : Number(f.grupo_id) }))
}

export async function leerProgresoDelAlumno(userId: string): Promise<TemaDelProgreso[]> {
  return progresoPorTema(await leerIntentosDelAlumno(userId))
}
