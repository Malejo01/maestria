import { cursosDeLaDocente, cursosDisponibles } from '@/lib/cursos-institucion-server'
import { sql } from '@/lib/db'
import { captureRouteFailure } from '@/lib/observability'

/**
 * L59 (K9) · ¿Hay que frenar a quien entra con el código suelto? Solo si el grupo es de un curso del instituto abierto de la
 * docente (la materia del grupo es copia de su programa) y la persona ni está en el grupo ni vino por el link del curso.
 * La invitación por nombre la mira quien llama. Sin los cursos, o si la lectura falla, no se frena (como antes).
 */
export async function soloEntraPorElInstituto(pedido: {
  docenteId: string
  materiaId: number
  classroomId: number
  userId: string | null
}): Promise<boolean> {
  try {
    if (!(await cursosDisponibles())) return false
    const cursos = await cursosDeLaDocente(pedido.docenteId)
    if (cursos.length === 0) return false
    const [materia] = (await sql`
      SELECT /* materia-del-grupo */ programa_compartido_id FROM teacher_programs
      WHERE id = ${pedido.materiaId} AND user_id = ${pedido.docenteId} AND personal = FALSE
    `) as { programa_compartido_id: number | null }[]
    const delPrograma = cursos.filter((c) => c.programaId === Number(materia?.programa_compartido_id)).map((c) => c.id)
    if (delPrograma.length === 0) return false
    if (pedido.userId === null) return true
    const yaEs = (await sql`
      SELECT /* ya-es-del-curso */ 1 AS si FROM classroom_members
      WHERE classroom_id = ${pedido.classroomId} AND user_id = ${pedido.userId} AND status = 'active'
      UNION ALL
      SELECT 1 FROM teacher_programs
      WHERE user_id = ${pedido.userId} AND personal = TRUE AND curso_id = ANY(${delPrograma}::int[])
      LIMIT 1
    `) as unknown[]
    return yaEs.length === 0
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/grupo-del-curso-server', operation: 'soloEntraPorElInstituto' })
    return false
  }
}
