import { sql } from './db'
import { captureRouteFailure } from './observability'
import { materiasDeSusCursos } from './plan-del-curso-server'
import { soloImprimirOExportar, type GrupoParaLaRegla } from './solo-imprimir'

/** ux79 · De sus programas del instituto, los que hoy no le mandan tareas a nadie. Si la lectura falla, ninguno: no se afirma nada. */
export async function programasSoloImprimir(docenteId: string, programaIds: readonly number[]): Promise<number[]> {
  try {
    // Qué materia es de qué programa lo dice `plan-del-curso-server`; acá solo se miran sus grupos.
    const { programas, materias } = await materiasDeSusCursos(docenteId)
    const ids = materias.flatMap((m) => (m.grupoId === null ? [] : [m.grupoId]))
    const filas = ids.length === 0 ? [] : ((await sql`
      SELECT c.id AS grupo_id, c.status,
             (SELECT COUNT(*)::int FROM classroom_members m WHERE m.classroom_id = c.id AND m.status = 'active' AND m.user_id <> c.teacher_id) AS member_count
      FROM classrooms c
      WHERE c.teacher_id = ${docenteId} AND c.id = ANY(${ids}::int[])
    `) as { grupo_id: number; status: string; member_count: number }[])
    const grupos: GrupoParaLaRegla[] = filas.map((g) => ({ ...g, teacher_program_id: materias.find((m) => m.grupoId === Number(g.grupo_id))?.materiaId }))
    // Sin materia todavía (se crea al armar) tampoco hay a quién mandarle.
    return [...new Set(programaIds)].filter(
      (programaId) => programas.includes(programaId) && materias.filter((m) => m.programaId === programaId).every((m) => soloImprimirOExportar(true, grupos, m.materiaId)),
    )
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/solo-imprimir-server', operation: 'programasSoloImprimir' })
    return []
  }
}
