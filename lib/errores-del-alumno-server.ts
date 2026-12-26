import { sql } from '@/lib/db'

/**
 * LS279b · Los errores frecuentes (`student_misconceptions`) de un alumno que ve UN docente.
 *
 * La tabla no guarda de qué grupo nació cada error (ver docs/calidad/ls279-misconceptions.md): solo la materia, por nombre.
 * Dos docentes con una materia del mismo nombre se veían los errores del otro, con su pista. Sin migración, un error cuenta
 * solo si el alumno tiene una respuesta en ese mismo tema (`topic_name` sale de la misma pregunta que el apunte) dentro de un
 * intento hecho en un grupo de ESE docente; o, para una vista de un solo grupo, en ese grupo.
 *
 * Límites conocidos (decididos en LS279): un error pedido en un intento que el alumno nunca terminó no aparece hasta que
 * termine uno con ese tema; y si el alumno resolvió el mismo tema en los dos grupos, el error nacido en el del otro docente
 * se sigue viendo (no se puede distinguir sin guardar el grupo: migración 074, decisión de Mauro).
 */
export interface OpcionesDeErrores {
  userId: string
  /** El docente que mira: solo cuentan los intentos de sus grupos. */
  docenteId: string
  /** Nombres de materia (como se guardan en `student_misconceptions.subject`). */
  materias: string[]
  /** Una vista de un solo grupo: solo cuentan los intentos de ese grupo. */
  classroomId?: number | null
  soloAbiertos: boolean
  /** Sin pista no se muestra (los temas que vinieron del navegador no traen). */
  conPista: boolean
  limite?: number | null
}

export type FilaDeError = { id: number; topic_name: string; misconception_type: string; tip: string; resolved: boolean; created_at: unknown }

export async function leerErroresDelAlumno(o: OpcionesDeErrores): Promise<FilaDeError[]> {
  if (o.materias.length === 0) return []
  return (await sql`
    SELECT m.id, m.subject, m.topic_name, m.misconception_type, m.tip, m.resolved, m.created_at
    FROM student_misconceptions m
    WHERE m.user_id = ${o.userId}
      AND m.subject = ANY(${o.materias})
      AND (${o.soloAbiertos}::boolean = FALSE OR m.resolved = FALSE)
      AND (${o.conPista}::boolean = FALSE OR m.tip <> '')
      AND EXISTS (
        SELECT 1
        FROM quiz_attempts att
        JOIN classrooms c ON c.id = att.classroom_id
        JOIN quiz_answers ans ON ans.quiz_attempt_id = att.id
        WHERE att.user_id = m.user_id
          AND c.teacher_id = ${o.docenteId}
          AND (${o.classroomId ?? null}::int IS NULL OR c.id = ${o.classroomId ?? null}::int)
          AND ans.topic_name = m.topic_name
      )
    ORDER BY m.created_at DESC
    LIMIT ${o.limite ?? null}::int
  `) as unknown as FilaDeError[]
}
