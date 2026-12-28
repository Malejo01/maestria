import { sql } from '@/lib/db'
import { tieneLa052 } from '@/lib/destinatarios-server'
import { normalizarModalidad } from '@/lib/modalidad'
import { mandadasDesdeFilas, TOPE_DE_MANDADAS } from '@/lib/tarea-docente'

/**
 * CG6 · A quién se mandó cada tarea de la docente: una fila por asignación, en UNA consulta. Solo grupos abiertos de ella y
 * tareas de ella. Sin la 052 no se lee la tabla de destinatarios (la válvula de siempre): las asignaciones individuales
 * siguen contando 1 y las «para varios» no existen.
 *
 * EQB1.3 · Cada fila trae además `total` (cuántos la reciben, exacto) y `nombres` (los dos primeros, ordenados): el grupo
 * entero = miembros activos sin la docente + invitaciones que todavía no entraron; «para varios» / individual = los suyos.
 * Una invitación cuyo nombre ya es el de un miembro activo del grupo es la misma persona (se funden al leer): no cuenta dos veces.
 * EQB38.1 · `sin_nadie`: quienes la recibían ya no están (mismo criterio que el informe del grupo: una invitación pendiente cuenta).
 * EQB38.2 · `destinatarios_activos`: de la lista, los que siguen en el grupo más las invitaciones (el «N de M» del informe).
 * C496 · Con `quizId`, la misma regla para una sola tarea (la pantalla de edición). Diagnósticos incluidos: no se filtra por tipo.
 * Sin GROUP BY: los destinatarios se agregan dentro de un LATERAL, así no hay columnas sin agrupar (42803).
 */
export async function leerMandadas(userId: string, quizId: number | null = null) {
  const con052 = await tieneLa052()
  const filas = (con052
    ? await sql`
        SELECT a.teacher_quiz_id, a.classroom_id, c.name, a.due_at, a.opens_at,
               (to_jsonb(a) ->> 'solo_user_id' IS NOT NULL OR to_jsonb(a) ->> 'solo_invitacion_id' IS NOT NULL) AS individual,
               COALESCE((to_jsonb(a) ->> 'para_varios')::boolean, false) AS para_varios,
               (SELECT COUNT(*)::int FROM classroom_assignment_alumnos d WHERE d.assignment_id = a.id) AS destinatarios,
               (SELECT COUNT(*)::int FROM classroom_assignment_alumnos d WHERE d.assignment_id = a.id
                  AND (d.invitation_id IS NOT NULL OR EXISTS (SELECT 1 FROM classroom_members dm
                       WHERE dm.classroom_id = a.classroom_id AND dm.user_id = d.user_id AND dm.status = 'active'))) AS destinatarios_activos,
               p.subject_name, r.total, r.nombres,
               (r.total = 0 AND to_jsonb(a) ->> 'solo_invitacion_id' IS NULL
                AND NOT EXISTS (SELECT 1 FROM classroom_assignment_alumnos y WHERE y.assignment_id = a.id AND y.invitation_id IS NOT NULL)) AS sin_nadie,
               (SELECT to_jsonb(u) ->> 'modalidad' FROM users u WHERE u.id = c.teacher_id) AS modalidad
        FROM classroom_assignments a
        JOIN classrooms c ON c.id = a.classroom_id
        JOIN teacher_programs p ON p.id = c.teacher_program_id
        CROSS JOIN LATERAL (
          SELECT COUNT(*)::int AS total, (ARRAY_AGG(q.n ORDER BY q.n, q.id))[1:2] AS nombres
          FROM (
            SELECT m.display_name AS n, m.id AS id
            FROM classroom_members m
            WHERE m.classroom_id = a.classroom_id AND m.status = 'active' AND m.user_id <> c.teacher_id
              AND ((to_jsonb(a) ->> 'solo_user_id' IS NULL AND to_jsonb(a) ->> 'solo_invitacion_id' IS NULL
                    AND NOT COALESCE((to_jsonb(a) ->> 'para_varios')::boolean, false))
                   OR m.user_id = to_jsonb(a) ->> 'solo_user_id'
                   OR m.user_id IN (SELECT x.user_id FROM classroom_assignment_alumnos x WHERE x.assignment_id = a.id))
            UNION ALL
            SELECT i.nombre AS n, -i.id AS id
            FROM classroom_invitations i
            WHERE i.classroom_id = a.classroom_id
              AND NOT EXISTS (SELECT 1 FROM classroom_members mm WHERE mm.classroom_id = i.classroom_id AND mm.status = 'active' AND lower(mm.display_name) = lower(i.nombre))
              AND ((to_jsonb(a) ->> 'solo_user_id' IS NULL AND to_jsonb(a) ->> 'solo_invitacion_id' IS NULL
                    AND NOT COALESCE((to_jsonb(a) ->> 'para_varios')::boolean, false))
                   OR i.id = (to_jsonb(a) ->> 'solo_invitacion_id')::int
                   OR i.id IN (SELECT x.invitation_id FROM classroom_assignment_alumnos x WHERE x.assignment_id = a.id))
          ) q
        ) r
        WHERE c.teacher_id = ${userId} AND c.status = 'open'
          AND a.teacher_quiz_id IN (SELECT id FROM teacher_quizzes WHERE user_id = ${userId})
          AND (${quizId}::int IS NULL OR a.teacher_quiz_id = ${quizId}::int)
        ORDER BY a.created_at DESC NULLS LAST, a.id DESC
        LIMIT ${TOPE_DE_MANDADAS}
      `
    : await sql`
        SELECT a.teacher_quiz_id, a.classroom_id, c.name, a.due_at, a.opens_at,
               (to_jsonb(a) ->> 'solo_user_id' IS NOT NULL OR to_jsonb(a) ->> 'solo_invitacion_id' IS NOT NULL) AS individual,
               false AS para_varios,
               0 AS destinatarios,
               p.subject_name, r.total, r.nombres,
               (r.total = 0 AND to_jsonb(a) ->> 'solo_invitacion_id' IS NULL) AS sin_nadie,
               (SELECT to_jsonb(u) ->> 'modalidad' FROM users u WHERE u.id = c.teacher_id) AS modalidad
        FROM classroom_assignments a
        JOIN classrooms c ON c.id = a.classroom_id
        JOIN teacher_programs p ON p.id = c.teacher_program_id
        CROSS JOIN LATERAL (
          SELECT COUNT(*)::int AS total, (ARRAY_AGG(q.n ORDER BY q.n, q.id))[1:2] AS nombres
          FROM (
            SELECT m.display_name AS n, m.id AS id
            FROM classroom_members m
            WHERE m.classroom_id = a.classroom_id AND m.status = 'active' AND m.user_id <> c.teacher_id
              AND ((to_jsonb(a) ->> 'solo_user_id' IS NULL AND to_jsonb(a) ->> 'solo_invitacion_id' IS NULL)
                   OR m.user_id = to_jsonb(a) ->> 'solo_user_id')
          ) q
        ) r
        WHERE c.teacher_id = ${userId} AND c.status = 'open'
          AND a.teacher_quiz_id IN (SELECT id FROM teacher_quizzes WHERE user_id = ${userId})
          AND (${quizId}::int IS NULL OR a.teacher_quiz_id = ${quizId}::int)
        ORDER BY a.created_at DESC NULLS LAST, a.id DESC
        LIMIT ${TOPE_DE_MANDADAS}
      `) as Record<string, unknown>[]
  // La modalidad se lee en la misma consulta (una vez por pedido; sin la 050 viene NULL = como siempre).
  return mandadasDesdeFilas(filas, normalizarModalidad(filas[0]?.modalidad) === 'particular')
}
