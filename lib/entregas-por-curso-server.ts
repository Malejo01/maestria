/**
 * EQD7.2 · Las entregas y el promedio por curso de las tareas mandadas a dos o más cursos. Lecturas fijas (las
 * asignaciones, los miembros, las notas y los invitados), sin importar cuántas tareas haya; la cuenta está en
 * lib/entregas-por-curso.ts. Sin ninguna tarea en varios cursos no se lee nada.
 */
import { sql } from '@/lib/db'
import { destinatarioDeFila } from '@/lib/destinatario'
import { conDestinatarios } from '@/lib/destinatarios-server'
import { invitadosSinEntrarPorGrupo } from '@/lib/alumnos-docente-server'
import { pendientesDeFila } from '@/lib/nota-parcial'
import type { FilaDeNotaPorTarea } from '@/lib/notas-por-tarea'
import { claveDeCurso, entregasPorCurso } from '@/lib/entregas-por-curso'
import { TOPE_DE_MANDADAS, type MandadaA } from '@/lib/tarea-docente'

/** Techo de las filas que se leen (miembros y notas). */
const TOPE_DE_FILAS = 20000

type Fila = Record<string, unknown>

export async function conEntregasPorCurso(teacherId: string, mandadas: Map<number, MandadaA[]>): Promise<Map<number, MandadaA[]>> {
  const enVarios = [...mandadas].filter(([, m]) => new Set(m.map((x) => x.classroomId)).size > 1).map(([id]) => id)
  if (enVarios.length === 0) return mandadas
  const filas = (await sql`
    SELECT a.id, a.classroom_id, a.teacher_quiz_id, a.due_at,
           COALESCE(to_jsonb(tq) ->> 'tipo', 'tarea') = 'diagnostico' AS diagnostico,
           to_jsonb(a) ->> 'para_varios' AS para_varios,
           to_jsonb(a) ->> 'solo_user_id' AS solo_user_id,
           to_jsonb(a) ->> 'solo_invitacion_id' AS solo_invitacion_id
    FROM classroom_assignments a
    JOIN classrooms c ON c.id = a.classroom_id
    JOIN teacher_quizzes tq ON tq.id = a.teacher_quiz_id
    WHERE c.teacher_id = ${teacherId} AND c.status = 'open' AND tq.user_id = ${teacherId}
      AND a.teacher_quiz_id = ANY(${enVarios}::int[])
    ORDER BY a.id DESC
    LIMIT ${TOPE_DE_MANDADAS}
  `) as Fila[]
  const ids = filas.map((f) => Number(f.id))
  const [conLista, miembros, notas, invitados] = await Promise.all([
    conDestinatarios(filas),
    sql`
      SELECT m.classroom_id, m.user_id, m.joined_at
      FROM classroom_members m
      JOIN classrooms c ON c.id = m.classroom_id
      WHERE c.teacher_id = ${teacherId} AND c.status = 'open' AND m.status = 'active' AND m.user_id <> c.teacher_id
      LIMIT ${TOPE_DE_FILAS}
    ` as unknown as Promise<Fila[]>,
    // La mejor nota calificada de cada alumno en cada tarea (sin nada calificado, el 0 guardado no es una nota).
    sql`
      SELECT att.assignment_id, att.user_id,
             MAX(att.score) FILTER (WHERE att.total_questions > COALESCE(att.ungraded_answers, 0)) AS mejor,
             COALESCE(SUM(att.ungraded_answers), 0)::int AS sin_calificar,
             MAX(att.score) FILTER (WHERE COALESCE(att.ungraded_answers, 0) = 0) AS mejor_completo,
             MAX((att.score * (att.total_questions - att.ungraded_answers) + att.ungraded_answers * 10.0) / NULLIF(att.total_questions, 0)) FILTER (WHERE att.ungraded_answers > 0) AS tope_pendiente
      FROM quiz_attempts att
      JOIN classroom_assignments a ON a.id = att.assignment_id AND a.classroom_id = att.classroom_id
      WHERE att.assignment_id = ANY(${ids}::int[])
        AND (to_jsonb(att) ->> 'practica_extra_id') IS NULL
      GROUP BY att.assignment_id, att.user_id
      LIMIT ${TOPE_DE_FILAS}
    ` as unknown as Promise<Fila[]>,
    invitadosSinEntrarPorGrupo(teacherId),
  ])
  const cuentas = entregasPorCurso(
    {
      asignaciones: conLista.map((f) => ({
        id: Number(f.id),
        classroomId: Number(f.classroom_id),
        quizId: Number(f.teacher_quiz_id),
        venceEl: (f.due_at as string | Date | null) ?? null,
        destinatario: destinatarioDeFila(f),
        diagnostico: f.diagnostico === true,
      })),
      miembros: miembros.map((m) => ({ classroomId: Number(m.classroom_id), userId: String(m.user_id), entro: (m.joined_at as string | Date | null) ?? null })),
      notas: notas.map((n) => ({ assignmentId: Number(n.assignment_id), userId: String(n.user_id), mejor: n.mejor === null || n.mejor === undefined ? null : Number(n.mejor), porCorregir: pendientesDeFila(n as unknown as FilaDeNotaPorTarea) })),
      invitados: [...invitados].flatMap(([classroomId, suyos]) => suyos.map((x) => ({ classroomId, id: x.id, creadaEl: x.creadaEl }))),
    },
    teacherId,
  )
  return new Map(
    [...mandadas].map(([quizId, lista]) => [
      quizId,
      lista.map((m) => {
        const entregas = cuentas.get(claveDeCurso(quizId, m.classroomId))
        return entregas ? { ...m, entregas } : m
      }),
    ]),
  )
}
