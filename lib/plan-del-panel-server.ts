import { captureRouteFailure } from '@/lib/observability'
import { cuestionariosGratisPorMes, cupoGratis, nivelQueAlcanza, opcionDePago, type OpcionDePago, type ResumenDelPlan } from '@/lib/planes'
import { resumenDelPlan } from '@/lib/planes-server'
import { cursosSinPlan, type SinPlan } from '@/lib/plan-del-curso-server'

export interface PlanDelPanelServidor {
  plan: ResumenDelPlan
  /** Lo que se le ofrece para renovar o subir de nivel, si hay precios cargados. */
  renovar: OpcionDePago | null
  /** L40-c (H4): las materias y los grupos de cursos del instituto, que hoy no cuentan para el plan. Solo si hay. */
  sinPlan?: SinPlan
}

/** El plan «exento»: la válvula cuando la lectura falla. La pantalla no muestra nada del plan. */
function planExento(): ResumenDelPlan {
  return {
    estado: 'exento',
    nivel: null,
    cupo: null,
    alumnos: 0,
    venceEl: null,
    diasRestantes: null,
    avisoDePruebaPendiente: false,
    cupoGratis: cupoGratis(),
    topeCuestionarios: cuestionariosGratisPorMes(),
    cuestionarios: null,
    docenteNuevo: true,
    tipo: 'particular',
    aulaCursos: 0,
    alumnosPorCurso: 35,
    permiteIndividual: true,
    permiteImprimirYMoodle: true,
    fundadoraDesde: null,
  }
}

/**
 * El plan del docente para el panel: lo usan GET /api/teacher/plan y la página
 * del docente (AQ1: llega leído en el servidor, sin esperar una consulta del
 * navegador). Un error leyendo el plan nunca cierra el panel.
 */
export async function planDelPanel(userId: string, email: string | null): Promise<PlanDelPanelServidor> {
  try {
    const resumen = await resumenDelPlan(userId, email)
    // Lo que se le ofrecería si quisiera pasar al nivel siguiente: la pantalla de vencimiento y el banner lo usan para el botón de pago.
    const necesita = Math.max(resumen.alumnos, 1)
    const nivel = resumen.nivel !== null && resumen.nivel > 0 ? resumen.nivel : nivelQueAlcanza(necesita)
    const sinPlan = await cursosSinPlan(userId)
    return { plan: resumen, renovar: nivel === null ? null : opcionDePago(nivel), ...(sinPlan.materias.length > 0 ? { sinPlan } : {}) }
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/plan', operation: 'GET' })
    return { plan: planExento(), renovar: null }
  }
}
