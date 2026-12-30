import { isAdminEmail } from '@/lib/ai-rate-limit'
import { sql } from '@/lib/db'
import { esDocenteDeCurso, PASOS_AUTODIDACTA, PASOS_DE_CURSO, type PersonaDelPublico } from '@/lib/embudo-publicos'
import { aIso } from '@/lib/a-iso'

/**
 * L60-4 · Los pasos de cada público, de tablas que ya existen. Admins, invitados y lo `ejemplo` no cuentan. Ninguna consulta
 * pide nombres; el email se lee solo para sacar a los admins y no sale de acá.
 */
const sinLaTabla = (error: unknown) => (error as { code?: string })?.code === '42P01'

type Base = { id: string; email: string | null; registro: string | Date; origen: string | null }

type FilaAutodidacta = Base & { diagnostico: boolean; practicas: number; pase: boolean }

/** «Me preparo solo»: quien no es docente y tiene una materia personal. Registro → diagnóstico hecho → 2 prácticas hechas → pase. */
export async function autodidactasDelEmbudo(): Promise<PersonaDelPublico<(typeof PASOS_AUTODIDACTA)[number]>[]> {
  const leer = (conPasesDelInstituto: boolean) =>
    (conPasesDelInstituto
      ? sql`
      SELECT u.id, u.email, u.created_at AS registro, to_jsonb(u) ->> 'origen' AS origen,
        EXISTS (SELECT 1 FROM autodidacta_resultados r WHERE r.user_id = u.id AND r.tipo = 'diagnostico') AS diagnostico,
        (SELECT COUNT(*) FROM autodidacta_resultados r WHERE r.user_id = u.id AND r.tipo = 'practica')::int AS practicas,
        (EXISTS (SELECT 1 FROM teacher_programs p WHERE p.user_id = u.id AND to_jsonb(p) ->> 'pase_hasta' IS NOT NULL)
          OR EXISTS (SELECT 1 FROM pases_del_instituto i WHERE i.user_id = u.id)) AS pase
      FROM users u
      WHERE COALESCE(u.role, 'ALUMNO') <> 'DOCENTE' AND COALESCE(u.is_guest, false) = false
        AND COALESCE((to_jsonb(u) ->> 'ejemplo')::boolean, false) = false
        AND EXISTS (SELECT 1 FROM teacher_programs p WHERE p.user_id = u.id AND (to_jsonb(p) ->> 'personal')::boolean
          AND COALESCE((to_jsonb(p) ->> 'ejemplo')::boolean, false) = false)
    `
      : sql`
      SELECT u.id, u.email, u.created_at AS registro, to_jsonb(u) ->> 'origen' AS origen,
        EXISTS (SELECT 1 FROM autodidacta_resultados r WHERE r.user_id = u.id AND r.tipo = 'diagnostico') AS diagnostico,
        (SELECT COUNT(*) FROM autodidacta_resultados r WHERE r.user_id = u.id AND r.tipo = 'practica')::int AS practicas,
        EXISTS (SELECT 1 FROM teacher_programs p WHERE p.user_id = u.id AND to_jsonb(p) ->> 'pase_hasta' IS NOT NULL) AS pase
      FROM users u
      WHERE COALESCE(u.role, 'ALUMNO') <> 'DOCENTE' AND COALESCE(u.is_guest, false) = false
        AND COALESCE((to_jsonb(u) ->> 'ejemplo')::boolean, false) = false
        AND EXISTS (SELECT 1 FROM teacher_programs p WHERE p.user_id = u.id AND (to_jsonb(p) ->> 'personal')::boolean
          AND COALESCE((to_jsonb(p) ->> 'ejemplo')::boolean, false) = false)
    `) as unknown as Promise<FilaAutodidacta[]>
  const filas = await leer(true).catch((error) => {
    if (!sinLaTabla(error)) throw error
    return leer(false)
  })
  return filas
    .filter((f) => !isAdminEmail(f.email))
    .map((f) => ({
      id: f.id,
      registro: aIso(f.registro) as string,
      canal: f.origen,
      pasos: { registro: true, diagnostico: f.diagnostico === true, dosPracticas: Number(f.practicas) >= 2, pase: f.pase === true },
    }))
}

type FilaDocente = Base & { plan_tipo: string | null; modalidad: string | null; curso_instituto: string | Date | null; grupo: string | Date | null; tarea: string | Date | null; primer_alumno: string | Date | null }

/** Docente de curso: registro → curso (un grupo o un curso del instituto) → tarea → el primer alumno la hizo. */
export async function docentesDeCursoDelEmbudo(): Promise<PersonaDelPublico<(typeof PASOS_DE_CURSO)[number]>[]> {
  const leer = (conCursos: boolean) =>
    (conCursos
      ? sql`
      SELECT u.id, u.email, u.created_at AS registro, to_jsonb(u) ->> 'origen' AS origen,
        to_jsonb(u) ->> 'plan_tipo' AS plan_tipo, to_jsonb(u) ->> 'modalidad' AS modalidad,
        (SELECT MIN(k.creado_el) FROM cursos_institucion k WHERE k.docente_id = u.id) AS curso_instituto,
        (SELECT MIN(c.created_at) FROM classrooms c WHERE c.teacher_id = u.id AND COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) = false) AS grupo,
        (SELECT MIN(a.created_at) FROM classroom_assignments a JOIN classrooms c ON c.id = a.classroom_id WHERE c.teacher_id = u.id AND COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) = false) AS tarea,
        (SELECT MIN(att.completed_at) FROM quiz_attempts att JOIN classroom_assignments a ON a.id = att.assignment_id JOIN classrooms c ON c.id = a.classroom_id
          WHERE c.teacher_id = u.id AND att.user_id <> c.teacher_id AND COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) = false) AS primer_alumno
      FROM users u
      WHERE u.role = 'DOCENTE' AND COALESCE(u.is_guest, false) = false AND COALESCE((to_jsonb(u) ->> 'ejemplo')::boolean, false) = false
    `
      : sql`
      SELECT u.id, u.email, u.created_at AS registro, to_jsonb(u) ->> 'origen' AS origen,
        to_jsonb(u) ->> 'plan_tipo' AS plan_tipo, to_jsonb(u) ->> 'modalidad' AS modalidad,
        NULL AS curso_instituto,
        (SELECT MIN(c.created_at) FROM classrooms c WHERE c.teacher_id = u.id AND COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) = false) AS grupo,
        (SELECT MIN(a.created_at) FROM classroom_assignments a JOIN classrooms c ON c.id = a.classroom_id WHERE c.teacher_id = u.id AND COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) = false) AS tarea,
        (SELECT MIN(att.completed_at) FROM quiz_attempts att JOIN classroom_assignments a ON a.id = att.assignment_id JOIN classrooms c ON c.id = a.classroom_id
          WHERE c.teacher_id = u.id AND att.user_id <> c.teacher_id AND COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) = false) AS primer_alumno
      FROM users u
      WHERE u.role = 'DOCENTE' AND COALESCE(u.is_guest, false) = false AND COALESCE((to_jsonb(u) ->> 'ejemplo')::boolean, false) = false
    `) as unknown as Promise<FilaDocente[]>
  const filas = await leer(true).catch((error) => {
    if (!sinLaTabla(error)) throw error
    return leer(false)
  })
  return filas
    .filter((f) => !isAdminEmail(f.email) && esDocenteDeCurso({ planTipo: f.plan_tipo, modalidad: f.modalidad, conCursoDelInstituto: f.curso_instituto !== null }))
    .map((f) => ({
      id: f.id,
      registro: aIso(f.registro) as string,
      canal: f.origen,
      pasos: { registro: true, curso: f.grupo !== null || f.curso_instituto !== null, tarea: f.tarea !== null, primerAlumno: f.primer_alumno !== null },
    }))
}
