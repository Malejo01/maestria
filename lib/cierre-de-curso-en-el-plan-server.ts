import { lugaresCrudos, lugaresDelDocente } from '@/lib/alumnos-docente-server'
import { cursosDeLaDocente } from '@/lib/cursos-institucion-server'
import { sql } from '@/lib/db'
import { tieneLa052 } from '@/lib/destinatarios-server'
import { quienesQuedanAfuera } from '@/lib/fuera-del-cupo'
import { cursosSinPlan } from '@/lib/plan-del-curso-server'
import { usaCursos } from '@/lib/modalidad'
import { cabeEnElGratis, CURSOS_GRATIS } from '@/lib/planes'
import { resumenDelPlan } from '@/lib/planes-server'
import { CURSOS_INSTITUTO } from '@/lib/textos'

/**
 * L48-8 (J5) · Qué pasa con el plan si la docente cierra este curso del instituto: cuántos alumnos empiezan a contar y, si con
 * ellos el plan le queda corto, para cuántos alcanza. null si el curso no es suyo o ya está cerrado.
 */
export interface AlCerrarElCurso {
  pasan: number
  /** Los alumnos que contarían en el plan después de cerrar (0 si no pasa nadie). */
  total: number
  /** C614: la materia (o materias) en cuyo grupo de tareas siguen; '' si no pasa nadie. */
  materia: string
  /** L59 (K12): cuántos quedan fuera del cupo después de cerrar. */
  fuera: number
  /** L59 (K12): en el gratis corto, le quedan otros cursos del instituto abiertos (a esos puede seguir mandando). */
  conOtrosCursos?: true
  corto:
    | { tipo: 'cupo'; cupo: number }
    /** Aula: el total entra, pero algún curso pasa del tope. */
    | { tipo: 'porCurso'; porCurso: number }
    /** `porCurso` null: la docente particular, que no tiene curso gratis (K10). */
    | { tipo: 'gratis'; particulares: number; porCurso: number | null }
    | null
}

const NADIE: AlCerrarElCurso = { pasan: 0, total: 0, materia: '', fuera: 0, corto: null }

export async function alCerrarElCurso(docenteId: string, email: string | null, cursoId: number): Promise<AlCerrarElCurso | null> {
  const cursos = await cursosDeLaDocente(docenteId)
  const curso = cursos.find((c) => c.id === cursoId)
  if (!curso) return null
  // Con otro curso abierto sobre el mismo programa, su materia sigue siendo «del instituto».
  if (cursos.some((c) => c.id !== cursoId && c.programaId === curso.programaId)) return NADIE
  const { grupos: ahoraAfuera } = await cursosSinPlan(docenteId)
  if (ahoraAfuera.length === 0) return NADIE
  const filas = (await sql`
      SELECT c.id AS grupo_id, p.subject_name AS materia
      FROM teacher_programs p
      JOIN classrooms c ON c.teacher_program_id = p.id AND c.teacher_id = p.user_id
      WHERE p.user_id = ${docenteId} AND p.personal = FALSE AND p.programa_compartido_id = ${curso.programaId}
      LIMIT 500
    `) as { grupo_id: number; materia: string }[]
  const delCurso = filas.map((f) => Number(f.grupo_id))
  const despuesAfuera = ahoraAfuera.filter((g) => !delCurso.includes(g))
  const [hoy, despues] = await Promise.all([lugaresDelDocente(docenteId, ahoraAfuera), lugaresDelDocente(docenteId, despuesAfuera)])
  const pasan = despues.total - hoy.total
  if (pasan <= 0) return NADIE
  const plan = await resumenDelPlan(docenteId, email)
  const materia = CURSOS_INSTITUTO.docente.cerrar.materias([...new Set(filas.map((f) => f.materia))])
  // K12: en el plan pago, los mismos que frena el envío (lib/fuera-del-cupo-server.ts).
  const afuera = await afueraDelPago(docenteId, plan, despuesAfuera)
  const corto = cortoPara(plan, despues, afuera)
  const conOtrosCursos = corto?.tipo === 'gratis' && cursos.some((c) => c.id !== cursoId)
  const fuera = corto?.tipo === 'gratis' ? fueraDelGratis(corto, despues) : afuera
  return { pasan, total: despues.total, materia, fuera, ...(conOtrosCursos ? { conOtrosCursos } : {}), corto }
}

type Plan = Awaited<ReturnType<typeof resumenDelPlan>>
type Lugares = Awaited<ReturnType<typeof lugaresDelDocente>>

/** L59 (O3) · Cuántos deja sin tareas nuevas un plan pago activo (en Aula, también por curso). Sin la 052 no se frena a nadie. */
async function afueraDelPago(docenteId: string, plan: Plan, sinGrupos: readonly number[]): Promise<number> {
  if (plan.estado !== 'activo' || plan.cupo === null || !(await tieneLa052())) return 0
  const [miembros, invitaciones, quitados] = await lugaresCrudos(docenteId, sinGrupos)
  return quienesQuedanAfuera({ miembros, invitaciones, quitados }, { cupo: plan.cupo, porCurso: plan.tipo === 'aula' ? plan.alumnosPorCurso : null }).personas
}

/** L59 (K12) · En el gratis entran los particulares del cupo y un curso (el más grande) hasta su tope; la particular, solo el cupo (K10). */
function fueraDelGratis(corto: { particulares: number; porCurso: number | null }, despues: Lugares): number {
  if (corto.porCurso === null) return Math.max(0, despues.total - corto.particulares)
  const tope = corto.porCurso
  const cursos = [...despues.porTipo.cursos].sort((a, b) => b - a)
  const delCurso = cursos.reduce((suma, n, i) => suma + (i < CURSOS_GRATIS ? Math.max(0, n - tope) : n), 0)
  return Math.max(0, despues.porTipo.particulares - corto.particulares) + delCurso
}

function cortoPara(plan: Plan, despues: Lugares, afuera: number): AlCerrarElCurso['corto'] {
  if (plan.estado === 'exento') return null
  // Sin plan pago vigente rige el gratis, con la misma regla que `estadoDelPlan`.
  if (plan.estado === 'gratis' || plan.estado === 'vencido') {
    const conCurso = usaCursos(plan.modalidad ?? null)
    const cabe = conCurso ? cabeEnElGratis(despues.porTipo) : despues.total <= plan.cupoGratis
    return cabe ? null : { tipo: 'gratis', particulares: plan.cupoGratis, porCurso: conCurso ? (plan.alumnosPorCurso ?? 35) : null }
  }
  if (plan.cupo !== null && despues.total > plan.cupo) return { tipo: 'cupo', cupo: plan.cupo }
  return afuera > 0 ? { tipo: 'porCurso', porCurso: plan.alumnosPorCurso } : null
}
