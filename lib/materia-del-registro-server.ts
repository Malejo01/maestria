import { captureRouteFailure } from '@/lib/observability'
import { cursosSinPlan, pedidoDelCursoSinPlan } from '@/lib/plan-del-curso-server'
import type { PedidoAcotable } from '@/lib/plan-del-curso'

/**
 * L48-5 (J2) · La materia que se anota en la fila de uso al generar. Lo de la materia de un curso del instituto no consume el plan:
 * por eso ahí solo se anota si el pedido es de su programa (misma materia y mismos temas). Si no, null, y cuenta como siempre.
 */
export async function materiaDelPedidoParaElRegistro<T extends PedidoAcotable & { teacherProgramId?: number | null }>(
  docenteId: string,
  params: T,
): Promise<number | null> {
  const id = params.teacherProgramId
  if (!id) return null
  try {
    if (!(await cursosSinPlan(docenteId)).materias.includes(id)) return id
    const delPrograma = await pedidoDelCursoSinPlan(docenteId, id, params)
    const igual =
      delPrograma !== null &&
      delPrograma.subject === params.subject.trim() &&
      delPrograma.topics.every((tema, i) => tema.name === params.topics[i]?.name?.trim())
    return igual ? id : null
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/materia-del-registro-server', operation: 'materiaDelPedidoParaElRegistro' })
    return null
  }
}
