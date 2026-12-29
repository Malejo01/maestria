import { lugaresDelDocente } from '@/lib/alumnos-docente-server'
import { cursosDeLaDocente } from '@/lib/cursos-institucion-server'
import { sql } from '@/lib/db'
import { cursosSinPlan } from '@/lib/plan-del-curso-server'
import { cabeEnElGratis } from '@/lib/planes'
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
  corto: { tipo: 'cupo'; cupo: number } | { tipo: 'gratis'; particulares: number; porCurso: number } | null
}

const NADIE: AlCerrarElCurso = { pasan: 0, total: 0, materia: '', corto: null }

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
  return { pasan, total: despues.total, materia, corto: cortoPara(plan, despues) }
}

function cortoPara(plan: Awaited<ReturnType<typeof resumenDelPlan>>, despues: Awaited<ReturnType<typeof lugaresDelDocente>>): AlCerrarElCurso['corto'] {
  if (plan.estado === 'exento') return null
  // Sin plan pago vigente rige el gratis, que se mide por tipo de lugar (particulares y un curso).
  if (plan.estado === 'gratis' || plan.estado === 'vencido') {
    return cabeEnElGratis(despues.porTipo) ? null : { tipo: 'gratis', particulares: plan.cupoGratis, porCurso: plan.alumnosPorCurso ?? 35 }
  }
  return plan.cupo !== null && despues.total > plan.cupo ? { tipo: 'cupo', cupo: plan.cupo } : null
}
