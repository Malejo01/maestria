import { lugaresDelDocente } from '@/lib/alumnos-docente-server'
import { cursosDeLaDocente } from '@/lib/cursos-institucion-server'
import { sql } from '@/lib/db'
import { cursosSinPlan } from '@/lib/plan-del-curso-server'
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
  corto: { tipo: 'cupo'; cupo: number } | { tipo: 'gratis'; particulares: number; porCurso: number } | null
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
  const corto = cortoPara(plan, despues)
  const conOtrosCursos = corto?.tipo === 'gratis' && cursos.some((c) => c.id !== cursoId)
  return { pasan, total: despues.total, materia, fuera: fueraDelCupo(corto, despues), ...(conOtrosCursos ? { conOtrosCursos } : {}), corto }
}

/** L59 (K12) · En el gratis entran los particulares del cupo y un curso (el más grande) hasta su tope; en el pago, el cupo a secas. */
function fueraDelCupo(corto: AlCerrarElCurso['corto'], despues: Awaited<ReturnType<typeof lugaresDelDocente>>): number {
  if (!corto) return 0
  if (corto.tipo === 'cupo') return Math.max(0, despues.total - corto.cupo)
  const cursos = [...despues.porTipo.cursos].sort((a, b) => b - a)
  const delCurso = cursos.reduce((suma, n, i) => suma + (i < CURSOS_GRATIS ? Math.max(0, n - corto.porCurso) : n), 0)
  return Math.max(0, despues.porTipo.particulares - corto.particulares) + delCurso
}

function cortoPara(plan: Awaited<ReturnType<typeof resumenDelPlan>>, despues: Awaited<ReturnType<typeof lugaresDelDocente>>): AlCerrarElCurso['corto'] {
  if (plan.estado === 'exento') return null
  // Sin plan pago vigente rige el gratis, que se mide por tipo de lugar (particulares y un curso).
  if (plan.estado === 'gratis' || plan.estado === 'vencido') {
    return cabeEnElGratis(despues.porTipo) ? null : { tipo: 'gratis', particulares: plan.cupoGratis, porCurso: plan.alumnosPorCurso ?? 35 }
  }
  return plan.cupo !== null && despues.total > plan.cupo ? { tipo: 'cupo', cupo: plan.cupo } : null
}
