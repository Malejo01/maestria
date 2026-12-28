import { cursosActivos } from '@/lib/cursos-institucion'
import { cursosDeLaDocente, cursosDisponibles } from '@/lib/cursos-institucion-server'
import { sql } from '@/lib/db'
import { esIdDeLaBase } from '@/lib/id-valido'
import { captureRouteFailure } from '@/lib/observability'
import { cuentaParaElPlanDeLaDocente, type CursoDelPedido } from '@/lib/plan-del-curso'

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
  // Lo barato primero: sin la variable de cursos o fuera del piloto no se consulta nada.
  if (!cursosActivos(process.env) || cuentaParaElPlanDeLaDocente({ delInstituto: true }, process.env, ahora)) return NADA
  try {
    if (!(await cursosDisponibles())) return NADA
    const programas = (await cursosDeLaDocente(docenteId)).map((c) => c.programaId)
    if (programas.length === 0) return NADA
    const filas = (await sql`
      SELECT p.id AS materia_id, c.id AS grupo_id
      FROM teacher_programs p
      LEFT JOIN classrooms c ON c.teacher_program_id = p.id AND c.teacher_id = p.user_id
      WHERE p.user_id = ${docenteId} AND p.personal = FALSE AND p.programa_compartido_id = ANY(${programas}::int[])
    `) as { materia_id: number; grupo_id: number | null }[]
    return {
      materias: [...new Set(filas.map((f) => Number(f.materia_id)))],
      grupos: filas.filter((f) => f.grupo_id != null).map((f) => Number(f.grupo_id)),
    }
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/plan-del-curso-server', operation: 'cursosSinPlan' })
    return NADA
  }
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
          `
        : await sql`
            SELECT c.id AS grupo_id FROM classroom_invitations i JOIN classrooms c ON c.id = i.classroom_id
            WHERE c.teacher_id = ${docenteId} AND c.status = 'open' AND i.id = ${Number(pedido.invitacionId)}
          `) as { grupo_id: number }[]
      return filas.length > 0 && filas.every((f) => esta(sin.grupos, f.grupo_id))
    }
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/plan-del-curso-server', operation: 'esDeUnCursoSinPlan' })
  }
  return false
}
