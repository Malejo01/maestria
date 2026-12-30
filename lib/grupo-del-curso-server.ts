import { cursosDeLaDocente, cursosDisponibles } from '@/lib/cursos-institucion-server'
import { sql } from '@/lib/db'
import { captureRouteFailure } from '@/lib/observability'
import { gruposDeSusCursos } from '@/lib/plan-del-curso-server'

/**
 * L59 (K9) · ¿Hay que frenar a quien entra con el código suelto? Solo si el grupo es de un curso del instituto abierto de la
 * docente (la materia del grupo es copia de su programa) y la persona ni está en el grupo ni vino por el link del curso.
 * Frenada, tampoco ve ni usa las invitaciones por nombre (cualquiera con el código entraría como otra persona).
 * Sin los cursos, o si la lectura falla, no se frena (como antes).
 */
export async function soloEntraPorElInstituto(classroomId: number, userId: string | null): Promise<boolean> {
  try {
    if (!(await cursosDisponibles())) return false
    const [grupo] = (await sql`SELECT /* docente-del-grupo */ teacher_id FROM classrooms WHERE id = ${classroomId}`) as { teacher_id: string }[]
    if (!grupo) return false
    const docenteId = String(grupo.teacher_id)
    const cursos = await cursosDeLaDocente(docenteId)
    // La materia del grupo la mira `plan-del-curso-server`: de qué programa de sus cursos es, si es de alguno.
    let delPrograma: number[] = []
    for (const programaId of new Set(cursos.map((c) => c.programaId))) {
      if ((await gruposDeSusCursos(docenteId, programaId)).grupos.includes(classroomId)) {
        delPrograma = cursos.filter((c) => c.programaId === programaId).map((c) => c.id)
        break
      }
    }
    if (delPrograma.length === 0) return false
    if (userId === null) return true
    const yaEs = (await sql`
      SELECT /* ya-es-del-curso */ 1 AS si FROM classroom_members
      WHERE classroom_id = ${classroomId} AND user_id = ${userId} AND status = 'active'
      UNION ALL
      SELECT 1 FROM teacher_programs
      WHERE user_id = ${userId} AND personal = TRUE AND curso_id = ANY(${delPrograma}::int[])
      LIMIT 1
    `) as unknown[]
    return yaEs.length === 0
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/grupo-del-curso-server', operation: 'soloEntraPorElInstituto' })
    return false
  }
}

/** L59 (K9) · Lo de la docente que es de un curso del instituto: ahí no se suma por `/aula/<código>` ni por nombre. */
export interface GruposDelCurso {
  codigos: string[]
  grupos: number[]
  materias: number[]
}

export async function gruposDelCursoDeLaDocente(docenteId: string): Promise<GruposDelCurso> {
  const nada: GruposDelCurso = { codigos: [], grupos: [], materias: [] }
  try {
    const { grupos, materias } = await gruposDeSusCursos(docenteId)
    if (grupos.length === 0) return { ...nada, materias }
    const filas = (await sql`SELECT join_code FROM classrooms WHERE teacher_id = ${docenteId} AND id = ANY(${grupos}::int[])`) as { join_code: string }[]
    return { codigos: filas.map((f) => String(f.join_code)), grupos, materias }
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/grupo-del-curso-server', operation: 'gruposDelCursoDeLaDocente' })
    return nada
  }
}
