import { lugaresCrudos } from '@/lib/alumnos-docente-server'
import { tieneLa052, type AlumnoDestinatario } from '@/lib/destinatarios-server'
import { quienesQuedanAfuera } from '@/lib/fuera-del-cupo'
import { pendientesDelGrupo } from '@/lib/invitaciones-pendientes-server'
import { captureRouteFailure } from '@/lib/observability'
import { cursosSinPlan } from '@/lib/plan-del-curso-server'
import { resumenDelPlan } from '@/lib/planes-server'

export interface RepartoDelGrupo {
  /** Los del grupo que quedan fuera del cupo. */
  userIds: string[]
  invitacionIds: number[]
  /** Los que sí reciben la tarea: miembros activos e invitaciones pendientes. */
  adentro: AlumnoDestinatario[]
}

/**
 * L59 (O3) · Si hay alguien de este grupo fuera del cupo de un plan pago, quiénes, y quiénes sí reciben.
 * Null: no hay nadie afuera (o no se puede saber, o falta la 052): la tarea se manda como siempre y no se avisa.
 */
export async function fueraDelCupoDelGrupo(teacherId: string, email: string | null, grupoId: number): Promise<RepartoDelGrupo | null> {
  try {
    const plan = await resumenDelPlan(teacherId, email)
    // Solo el plan pago: el vencido ya no manda (K11) y el exento no tiene cupo.
    if (plan.estado !== 'activo' || plan.cupo === null) return null
    const porCurso = plan.tipo === 'aula' ? plan.alumnosPorCurso : null
    if (porCurso === null && plan.alumnos <= plan.cupo) return null
    if (!(await tieneLa052())) return null
    const sinGrupos = (await cursosSinPlan(teacherId)).grupos
    if (sinGrupos.includes(grupoId)) return null
    const [miembros, invitaciones, quitados] = await lugaresCrudos(teacherId, sinGrupos)
    const afuera = quienesQuedanAfuera({ miembros, invitaciones, quitados }, { cupo: plan.cupo, porCurso }).porGrupo.get(grupoId)
    if (!afuera) return null
    const pendientes = await pendientesDelGrupo(grupoId)
    const adentro: AlumnoDestinatario[] = [
      ...miembros.filter((m) => m.grupoId === grupoId && !m.ejemplo && !afuera.userIds.includes(m.userId)).map((m) => ({ userId: m.userId })),
      ...pendientes.filter((i) => !afuera.invitacionIds.includes(i.id)).map((i) => ({ invitacionId: i.id })),
    ]
    return { ...afuera, adentro }
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/fuera-del-cupo-server', operation: 'fueraDelCupoDelGrupo' })
    return null
  }
}
