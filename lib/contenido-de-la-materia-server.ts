import { sql } from '@/lib/db'
import { normalizarModalidad, type Modalidad } from '@/lib/modalidad'

export interface ContenidoDeLaMateria {
  tareas: number
  grupos: number
  alumnos: number
  modalidad: Modalidad | null
}

/**
 * L43 · C553: lo que se va en cascada al borrar una materia. Null si no es de la docente.
 * Alumnos: los miembros activos, por cuenta (dos con el mismo nombre son dos), más los agregados por nombre que no
 * coinciden con ningún miembro, o sea, los que todavía no entraron.
 */
export async function contenidoDeLaMateria(programId: number, teacherId: string): Promise<ContenidoDeLaMateria | null> {
  const filas = (await sql`
    SELECT
      (SELECT COUNT(*) FROM teacher_quizzes q WHERE q.teacher_program_id = p.id)::int AS tareas,
      (SELECT COUNT(*) FROM classrooms c WHERE c.teacher_program_id = p.id)::int AS grupos,
      ((SELECT COUNT(DISTINCT m.user_id)
          FROM classroom_members m JOIN classrooms c ON c.id = m.classroom_id
         WHERE c.teacher_program_id = p.id AND m.status = 'active')
       + (SELECT COUNT(DISTINCT lower(trim(i.nombre)))
            FROM classroom_invitations i JOIN classrooms c ON c.id = i.classroom_id
           WHERE c.teacher_program_id = p.id
             AND NOT EXISTS (
               SELECT 1 FROM classroom_members m JOIN classrooms g ON g.id = m.classroom_id
                WHERE g.teacher_program_id = p.id AND m.status = 'active' AND lower(trim(m.display_name)) = lower(trim(i.nombre)))))::int AS alumnos,
      (SELECT to_jsonb(u) ->> 'modalidad' FROM users u WHERE u.id = p.user_id) AS modalidad
    FROM teacher_programs p
    WHERE p.id = ${programId} AND p.user_id = ${teacherId}
    LIMIT 1
  `) as { tareas: number; grupos: number; alumnos: number; modalidad: string | null }[]

  const fila = filas[0]
  if (!fila) return null
  return { tareas: fila.tareas, grupos: fila.grupos, alumnos: fila.alumnos, modalidad: normalizarModalidad(fila.modalidad) }
}
