import { sql } from './db'
import { captureRouteFailure } from './observability'
import { soloImprimirOExportar, type GrupoParaLaRegla } from './solo-imprimir'

/** ux79 · De sus programas del instituto, los que hoy no le mandan tareas a nadie. Si la lectura falla, ninguno: no se afirma nada. */
export async function programasSoloImprimir(docenteId: string, programaIds: readonly number[]): Promise<number[]> {
  try {
    // Una sola consulta: las materias de esos programas con sus grupos (la misma definición que `plan-del-curso-server`).
    const filas = (await sql`
      SELECT p.programa_compartido_id AS programa_id, p.id AS teacher_program_id, c.status,
             (SELECT COUNT(*)::int FROM classroom_members m WHERE m.classroom_id = c.id AND m.status = 'active' AND m.user_id <> c.teacher_id) AS member_count
      FROM teacher_programs p
      LEFT JOIN classrooms c ON c.teacher_program_id = p.id AND c.teacher_id = p.user_id
      WHERE p.user_id = ${docenteId} AND p.personal = FALSE AND p.programa_compartido_id = ANY(${[...programaIds]}::int[])
    `) as (GrupoParaLaRegla & { programa_id: number })[]
    // Sin materia todavía (se crea al armar) tampoco hay a quién mandarle.
    return [...new Set(programaIds)].filter((programaId) => {
      const suyas = filas.filter((f) => Number(f.programa_id) === programaId)
      return suyas.every((f) => soloImprimirOExportar(true, suyas, Number(f.teacher_program_id)))
    })
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/solo-imprimir-server', operation: 'programasSoloImprimir' })
    return []
  }
}
