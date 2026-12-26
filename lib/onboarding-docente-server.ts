import { sql } from '@/lib/db'
import { createUniqueJoinCode } from '@/lib/classrooms-server'
import type { CursoAbierto } from '@/lib/agregar-alumno'
import { leerModalidad } from '@/lib/modalidad-server'
import { calcularOnboarding, contarTemas, type EstadoOnboarding } from '@/lib/onboarding-docente'

export type OnboardingDocente = EstadoOnboarding

/**
 * Lee de la base todo lo que hace falta para deducir «Tus primeros pasos» de un
 * docente. Son lecturas chicas sobre índices que ya existen (por docente y por
 * grupo); no escribe nada. Lo de ejemplo (V2) y la materia personal (E1) no cuentan.
 */
export async function leerOnboardingDocente(teacherId: string): Promise<OnboardingDocente> {
  const [programas, grupos, aprobadas, modalidad] = await Promise.all([
    sql`
      SELECT id, units
      FROM teacher_programs
      WHERE user_id = ${teacherId} AND status = 'active'
        -- E1: la materia personal (autodidacta) no cuenta como materia del docente.
        AND COALESCE((to_jsonb(teacher_programs) ->> 'personal')::boolean, false) = false
        -- AM7b: la materia de ejemplo (AG9) SÍ cuenta, pero sólo para el paso 1: es su atajo.
        -- Los pasos 2 a 5 siguen contando datos reales (grupos, cuestionarios y alumnos de verdad).
    ` as unknown as Promise<{ id: number; units: unknown }[]>,
    sql`
      SELECT c.id,
             (SELECT COUNT(*)::int FROM classroom_members m
               WHERE m.classroom_id = c.id AND m.status = 'active' AND m.user_id <> ${teacherId}) AS alumnos,
             -- AM7c: una alumna invitada («Todavía no entró») ya está agregada: cuenta para el paso 2.
             (SELECT COUNT(*)::int FROM classroom_invitations i WHERE i.classroom_id = c.id) AS invitados,
             -- L0: cuentan también las individuales (un diagnóstico armado para un alumno).
             (SELECT COUNT(*)::int FROM classroom_assignments a WHERE a.classroom_id = c.id) AS tareas_mandadas,
             (SELECT COUNT(*)::int FROM quiz_attempts att
               WHERE att.classroom_id = c.id AND att.assignment_id IS NOT NULL AND att.user_id <> ${teacherId}) AS intentos
      FROM classrooms c
      WHERE c.teacher_id = ${teacherId} AND c.status = 'open' AND COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) = false
    ` as unknown as Promise<{ id: number; alumnos: number; invitados: number; tareas_mandadas: number; intentos: number }[]>,
    sql`
      SELECT COUNT(*)::int AS total FROM teacher_quizzes q
      WHERE q.user_id = ${teacherId} AND COALESCE(q.status, '') <> 'pending_share'
        -- AM5: un borrador todavía no cuenta como «Generar y revisar»: cuenta al guardarlo (sin la 058, to_jsonb da NULL).
        AND COALESCE((to_jsonb(q) ->> 'borrador')::boolean, false) = false
        AND NOT EXISTS (SELECT 1 FROM teacher_programs p WHERE p.id = q.teacher_program_id AND COALESCE((to_jsonb(p) ->> 'ejemplo')::boolean, false))
    ` as unknown as Promise<{ total: number }[]>,
    leerModalidad(teacherId),
  ])

  const suma = (campo: 'alumnos' | 'invitados' | 'tareas_mandadas' | 'intentos') =>
    grupos.reduce((total, grupo) => total + Number(grupo[campo] ?? 0), 0)

  return calcularOnboarding({
    materias: programas.length,
    temas: programas.reduce((total, programa) => total + contarTemas(programa.units), 0),
    alumnos: suma('alumnos') + suma('invitados'),
    cursoCreado: modalidad === 'curso' && grupos.length > 0,
    tareasAprobadas: Number(aprobadas[0]?.total ?? 0),
    tareasMandadas: suma('tareas_mandadas'),
    intentos: suma('intentos'),
  })
}

/**
 * El grupo automático: el docente nunca ve un botón "crear aula". Cuando va a
 * sumar a su primer alumno, el grupo de esa materia aparece detrás.
 *
 * Idempotente: si la materia ya tiene un grupo abierto, devuelve ése. El grupo
 * se llama como la materia; el docente puede renombrarlo después.
 *
 * Devuelve null si la materia no es de ese docente.
 */
export type GrupoDeLaMateria = { id: number; nombre: string; codigo: string }

/**
 * Busca sin escribir. `materiaEsDeLaDocente` distingue «la materia no es tuya»
 * (404) de «todavía no tiene grupo» (hay que crearlo, y ahí se mira el cupo).
 */
export async function grupoAbiertoDe(
  teacherId: string,
  teacherProgramId: number,
): Promise<{ materia: { id: number; subject_name: string } | null; grupo: GrupoDeLaMateria | null }> {
  const programas = (await sql`
    SELECT id, subject_name
    FROM teacher_programs
    WHERE id = ${teacherProgramId} AND user_id = ${teacherId} AND status = 'active'
    LIMIT 1
  `) as { id: number; subject_name: string }[]

  const programa = programas[0]
  if (!programa) return { materia: null, grupo: null }

  const existentes = (await sql`
    SELECT id, name, join_code
    FROM classrooms
    WHERE teacher_id = ${teacherId} AND teacher_program_id = ${teacherProgramId} AND status = 'open'
    ORDER BY created_at ASC, id ASC
    LIMIT 1
  `) as { id: number; name: string; join_code: string }[]

  const grupo = existentes[0]
    ? { id: Number(existentes[0].id), nombre: existentes[0].name, codigo: existentes[0].join_code }
    : null
  return { materia: programa, grupo }
}

/** EQB28.1 · Todos los grupos abiertos de una materia de la docente: con dos o más, el alta pregunta a cuál. */
export async function gruposAbiertosDe(teacherId: string, teacherProgramId: number): Promise<GrupoDeLaMateria[]> {
  const filas = (await sql`
    SELECT id, name, join_code
    FROM classrooms
    WHERE teacher_id = ${teacherId} AND teacher_program_id = ${teacherProgramId} AND status = 'open'
    ORDER BY created_at ASC, id ASC
  `) as { id: number; name: string; join_code: string }[]
  return filas.map((f) => ({ id: Number(f.id), nombre: f.name, codigo: f.join_code }))
}

/** EQB28.1 · Los cursos abiertos de la docente, para el campo «Curso» de «Agregar alumno». */
export async function cursosAbiertosDelDocente(teacherId: string): Promise<CursoAbierto[]> {
  const filas = (await sql`
    SELECT id, name, teacher_program_id
    FROM classrooms
    WHERE teacher_id = ${teacherId} AND status = 'open'
    ORDER BY name ASC, id ASC
  `) as { id: number; name: string; teacher_program_id: number }[]
  return filas.map((f) => ({ id: Number(f.id), nombre: f.name, materiaId: Number(f.teacher_program_id) }))
}

export async function asegurarGrupoDe(
  teacherId: string,
  teacherProgramId: number,
): Promise<GrupoDeLaMateria | null> {
  const { materia: programa, grupo } = await grupoAbiertoDe(teacherId, teacherProgramId)
  if (!programa) return null
  if (grupo) return grupo

  const codigo = await createUniqueJoinCode()
  const creados = (await sql`
    INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status, created_at, updated_at)
    VALUES (${teacherId}, ${teacherProgramId}, ${programa.subject_name}, ${codigo}, 'open', NOW(), NOW())
    RETURNING id, name, join_code
  `) as { id: number; name: string; join_code: string }[]

  return { id: Number(creados[0].id), nombre: creados[0].name, codigo: creados[0].join_code }
}
