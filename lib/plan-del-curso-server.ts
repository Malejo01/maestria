import { cursosActivos } from '@/lib/cursos-institucion'
import { cursosDeLaDocente, cursosDisponibles } from '@/lib/cursos-institucion-server'
import { sql } from '@/lib/db'
import { esIdDeLaBase } from '@/lib/id-valido'
import { captureRouteFailure } from '@/lib/observability'
import { acotarAlProgramaDelCurso, cuentaParaElPlanDeLaDocente, type CursoDelPedido, type PedidoAcotable, type ProgramaDelCurso } from '@/lib/plan-del-curso'

/**
 * L40-c (H4) · Las materias y los grupos de la docente que hoy no cuentan para su plan. Con la función de cursos apagada, pasado el
 * piloto, sin cursos abiertos o si la lectura falla: ninguno (la regla de siempre).
 */
export interface SinPlan {
  materias: number[]
  grupos: number[]
}

const NADA: SinPlan = { materias: [], grupos: [] }

export async function cursosSinPlan(docenteId: string, ahora: Date = new Date()): Promise<SinPlan> {
  try {
    return await leerSinPlan(docenteId, ahora)
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/plan-del-curso-server', operation: 'cursosSinPlan' })
    return NADA
  }
}

/**
 * L53 · Para lo que no tiene vuelta (borrar): si no se puede saber qué es del instituto, lanza en vez de contestar «nada». Las
 * válvulas de `cursosDisponibles` se tragan sus errores, así que un «no» se confirma contra la base.
 */
export async function cursosSinPlanOFalla(docenteId: string, ahora: Date = new Date()): Promise<SinPlan> {
  return leerSinPlan(docenteId, ahora, true)
}

/** L62-5 · `incluirCerrados`: en vez de los abiertos hoy, los abiertos en algún momento entre `desde` y `hasta` (el informe del piloto). */
export type PeriodoConCerrados = { incluirCerrados: true; desde: string; hasta: string }

/**
 * L59 (K9) · Las materias y los grupos de sus cursos abiertos, haya piloto o no (no habla del plan). Con `programaId`, solo los de
 * ese programa. Con los cursos apagados, nada; si la lectura falla, lanza.
 */
export async function gruposDeSusCursos(docenteId: string, programaId?: number, periodo?: PeriodoConCerrados): Promise<SinPlan> {
  return leerSinPlan(docenteId, new Date(), false, { sinMirarElPiloto: true, programaId, periodo })
}

/** ux79 · Qué programas se miraron y, de cada materia suya, el programa del que sale y sus grupos. */
export interface MateriasDeSusCursos {
  programas: number[]
  materias: { programaId: number; materiaId: number; grupoId: number | null }[]
}

/** ux79 · Como `gruposDeSusCursos`, sin perder de qué programa es cada materia. */
export async function materiasDeSusCursos(docenteId: string): Promise<MateriasDeSusCursos> {
  const leido: MateriasDeSusCursos = { programas: [], materias: [] }
  await leerSinPlan(docenteId, new Date(), false, { sinMirarElPiloto: true, leido })
  return leido
}

async function leerSinPlan(docenteId: string, ahora: Date, confirmarElNo = false, opciones: { sinMirarElPiloto?: boolean; programaId?: number; periodo?: PeriodoConCerrados; leido?: MateriasDeSusCursos } = {}): Promise<SinPlan> {
  // Lo barato primero: sin la variable de cursos o fuera del piloto no se consulta nada.
  if (!cursosActivos(process.env) || (!opciones.sinMirarElPiloto && cuentaParaElPlanDeLaDocente({ delInstituto: true }, process.env, ahora))) return NADA
  if (!(await cursosDisponibles())) {
    if (!confirmarElNo) return NADA
    const [fila] = (await sql`SELECT to_regclass('cursos_institucion') AS tabla`) as { tabla: string | null }[]
    if (fila?.tabla) throw new Error('No se pudo comprobar la función de cursos')
    return NADA
  }
  const cursos = opciones.periodo ? await cursosDeLaDocente(docenteId, opciones.periodo) : await cursosDeLaDocente(docenteId)
  const programas = cursos.map((c) => c.programaId).filter((id) => opciones.programaId === undefined || id === opciones.programaId)
  if (programas.length === 0) return NADA
  const filas = (await sql`
    SELECT p.id AS materia_id, c.id AS grupo_id, p.programa_compartido_id AS programa_id
    FROM teacher_programs p
    LEFT JOIN classrooms c ON c.teacher_program_id = p.id AND c.teacher_id = p.user_id
    WHERE p.user_id = ${docenteId} AND p.personal = FALSE AND p.programa_compartido_id = ANY(${programas}::int[])
    ORDER BY p.id, c.id
    LIMIT 500
  `) as { materia_id: number; grupo_id: number | null; programa_id: number }[]
  // Con el LIMIT lleno faltan filas: no se informa ningún programa como mirado.
  if (opciones.leido && filas.length < 500) {
    opciones.leido.programas = programas.map(Number)
    opciones.leido.materias = filas.map((f) => ({ programaId: Number(f.programa_id), materiaId: Number(f.materia_id), grupoId: f.grupo_id == null ? null : Number(f.grupo_id) }))
  }
  return {
    materias: [...new Set(filas.map((f) => Number(f.materia_id)))],
    grupos: filas.filter((f) => f.grupo_id != null).map((f) => Number(f.grupo_id)),
  }
}

/**
 * L51 (C618): tiene un curso abierto del instituto y ninguna materia propia fuera de esos cursos. Con eso, «0 alumnos en tu curso»
 * habla de un plan que no usa.
 */
export async function soloDaCursosDelInstituto(docenteId: string): Promise<boolean> {
  if (!(await cursosDisponibles()) || (await cursosDeLaDocente(docenteId)).length === 0) return false
  const { materias } = await cursosSinPlan(docenteId)
  const propias = (await sql`
    SELECT 1 FROM teacher_programs
    WHERE user_id = ${docenteId} AND status = 'active'
      AND COALESCE((to_jsonb(teacher_programs) ->> 'personal')::boolean, false) = false
      AND NOT (id = ANY(${materias}::int[]))
    LIMIT 1
  `) as unknown[]
  return propias.length === 0
}

/** ¿Este pedido es de un curso del instituto que hoy no cuenta para el plan? Todo se lee filtrando por la docente. */
export async function esDeUnCursoSinPlan(docenteId: string, pedido: CursoDelPedido, ahora: Date = new Date()): Promise<boolean> {
  const sin = await cursosSinPlan(docenteId, ahora)
  if (sin.materias.length === 0) return false
  const esta = (ids: number[], id: unknown) => ids.includes(Number(id))
  if (esta(sin.materias, pedido.materiaId) || esta(sin.grupos, pedido.grupoId)) return true
  try {
    if (esIdDeLaBase(Number(pedido.cuestionarioId))) {
      const [fila] = (await sql`
        SELECT teacher_program_id FROM teacher_quizzes WHERE id = ${Number(pedido.cuestionarioId)} AND user_id = ${docenteId}
      `) as { teacher_program_id: number | null }[]
      if (fila && esta(sin.materias, fila.teacher_program_id)) return true
    }
    if (pedido.alumnoId || esIdDeLaBase(Number(pedido.invitacionId))) {
      const filas = (pedido.alumnoId
        ? await sql`
            SELECT c.id AS grupo_id FROM classroom_members m JOIN classrooms c ON c.id = m.classroom_id
            WHERE c.teacher_id = ${docenteId} AND c.status = 'open' AND m.user_id = ${pedido.alumnoId}
            LIMIT 200
          `
        : await sql`
            SELECT c.id AS grupo_id FROM classroom_invitations i JOIN classrooms c ON c.id = i.classroom_id
            WHERE c.teacher_id = ${docenteId} AND c.status = 'open' AND i.id = ${Number(pedido.invitacionId)}
            LIMIT 1
          `) as { grupo_id: number }[]
      // Si llegó al LIMIT no se sabe si TODOS son del curso: regla de siempre.
      return filas.length > 0 && filas.length < 200 && filas.every((f) => esta(sin.grupos, f.grupo_id))
    }
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/plan-del-curso-server', operation: 'esDeUnCursoSinPlan' })
  }
  return false
}

/**
 * El pedido de generar de una materia del curso, con la materia y los temas del programa GUARDADO (nunca los del cliente). null si la
 * materia no es de un curso que no cuenta, o si pide un tema que no está en el programa: ahí vale el plan.
 */
export async function pedidoDelCursoSinPlan<T extends PedidoAcotable>(docenteId: string, materiaId: number, params: T): Promise<T | null> {
  if (!(await esDeUnCursoSinPlan(docenteId, { materiaId }))) return null
  try {
    const [programa] = (await sql`
      SELECT subject_name, units, nivel, grado, pedagogy_profile FROM teacher_programs
      WHERE id = ${materiaId} AND user_id = ${docenteId} LIMIT 1
    `) as ProgramaDelCurso[]
    return programa ? acotarAlProgramaDelCurso(params, programa) : null
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/plan-del-curso-server', operation: 'pedidoDelCursoSinPlan' })
    return null
  }
}
