import { sql } from '@/lib/db'
import { conIdsUnicos } from '@/lib/ids-de-preguntas'
import { captureRouteFailure } from '@/lib/observability'
import { cursosSinPlan, pedidoDelCursoSinPlan } from '@/lib/plan-del-curso-server'
import type { PedidoAcotable, ProgramaDelCurso } from '@/lib/plan-del-curso'
import { stableStringify } from '@/lib/stable-json'
import { normalizeUnits, pedagogyProfileToContext } from '@/lib/teacher-programs'
import type { PedagogyProfile } from '@/lib/types'

const cadena = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
type Nombrado = { name?: unknown; title?: unknown; topics?: Nombrado[] }
const nombresDe = (unidades: unknown) =>
  (Array.isArray(unidades) ? (unidades as Nombrado[]) : [])
    .flatMap((u) => [u, ...(Array.isArray(u?.topics) ? u.topics : [])])
    .flatMap((x) => [cadena(x?.name), cadena(x?.title)])
    .filter(Boolean)

/**
 * ¿El pedido trae algo escrito que no sale de la materia guardada? Nivel y año no se miran: la pantalla los toma del perfil de la
 * docente. Las previas tampoco: son las preguntas que ya sumó del banco.
 */
function traeTextoPropio(params: PedidoAcotable, programa: ProgramaDelCurso): boolean {
  const contexto = cadena(params.pedagogyContext)
  if (contexto && contexto !== pedagogyProfileToContext(programa.pedagogy_profile as unknown as PedagogyProfile).trim()) return true
  if (cadena(params.carrera) && cadena(params.carrera) !== cadena(programa.pedagogy_profile?.degree)) return true
  if (cadena(params.subject) !== cadena(programa.subject_name) || cadena(params.rejectionNote)) return true
  const guardados = new Set([...nombresDe(programa.units), ...nombresDe(normalizeUnits(programa.units))])
  return [...nombresDe(params.subjectUnits), ...params.topics.map((t) => cadena(t?.name)).filter(Boolean)].some((n) => !guardados.has(n))
}

async function traeTextoPropioGuardado(docenteId: string, materiaId: number, params: PedidoAcotable): Promise<boolean> {
  const [programa] = (await sql`
    SELECT subject_name, units, pedagogy_profile FROM teacher_programs WHERE id = ${materiaId} AND user_id = ${docenteId} LIMIT 1
  `) as ProgramaDelCurso[]
  return Boolean(programa) && traeTextoPropio(params, programa)
}

/** ¿Cada pregunta que se manda a la IA es una de las guardadas? (cada guardada vale una sola vez). */
export function coincidenConLasGuardadas(enviadas: unknown[], guardadas: unknown): boolean {
  // La pantalla renombra los ids repetidos (`conIdsUnicos`): se compara contra esa versión.
  const quedan = conIdsUnicos(Array.isArray(guardadas) ? (guardadas as unknown[]) : []).map((p) => stableStringify(p))
  return enviadas.every((p) => {
    const i = quedan.indexOf(stableStringify(p))
    if (i >= 0) quedan.splice(i, 1)
    return i >= 0
  })
}

/**
 * L48-5 (J2) · La materia que se anota en la fila de uso al generar, y el pedido con el que se genera. Lo anotado a la materia de un
 * curso del instituto no consume el plan: por eso ahí el pedido sale del programa guardado (materia, unidades, temas, nivel y
 * carrera; del cliente quedan solo cantidad, tipos, modo, dificultad y las previas recortadas). Si no se puede armar así, o lleva
 * texto libre que haya que conservar (`conTextoLibre`, o `conservarTextoPropio` si trae algo distinto de lo guardado), el pedido va
 * como llegó y no se anota: cuenta como siempre.
 */
export async function pedidoParaElRegistro<T extends PedidoAcotable & { teacherProgramId?: number | null }>(
  docenteId: string,
  params: T,
  { conTextoLibre = false, conservarTextoPropio = false }: { conTextoLibre?: boolean; conservarTextoPropio?: boolean } = {},
): Promise<{ params: T; materiaId: number | null }> {
  const id = params.teacherProgramId
  const sinAnotar = { params, materiaId: null }
  if (!id) return sinAnotar
  try {
    if (!(await cursosSinPlan(docenteId)).materias.includes(id)) return { params, materiaId: id }
    if (conTextoLibre) return sinAnotar
    if (conservarTextoPropio && (await traeTextoPropioGuardado(docenteId, id, params))) return sinAnotar
    const delPrograma = await pedidoDelCursoSinPlan(docenteId, id, params)
    return delPrograma ? { params: delPrograma, materiaId: id } : sinAnotar
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/materia-del-registro-server', operation: 'pedidoParaElRegistro' })
    return sinAnotar
  }
}
