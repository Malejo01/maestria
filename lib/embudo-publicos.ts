import { canalDeCohorte, semanaDeRegistro, type CanalDeCohorte } from '@/lib/embudo-hitos'
import { normalizarModalidad } from '@/lib/modalidad'
import { CANALES } from '@/lib/origen'
import { tipoDePlan } from '@/lib/planes'

/**
 * L60-4 · El embudo por público: «Me preparo solo» y la docente de curso, con las mismas cohortes que el de docentes (semana de
 * registro × canal; cada paso se cuenta por separado, sobre los registrados). Puro; la base está en embudo-publicos-server.ts.
 */
export const PASOS_AUTODIDACTA = ['registro', 'diagnostico', 'dosPracticas', 'pase'] as const
export const PASOS_DE_CURSO = ['registro', 'curso', 'tarea', 'primerAlumno'] as const
export type PasoDePublico = (typeof PASOS_AUTODIDACTA)[number] | (typeof PASOS_DE_CURSO)[number]

/** Sin nombre ni email a propósito (el autodidacta puede ser menor). El `id` solo sirve para el filtro y no se dibuja. */
export interface PersonaDelPublico<P extends PasoDePublico = PasoDePublico> {
  id: string
  registro: string | Date
  canal: string | null
  pasos: Record<P, boolean>
}

/**
 * Plan Aula, un curso del instituto, o la modalidad «curso» guardada. A diferencia del cupo (`usaCursos`), sin dato NO cuenta:
 * acá se mide un público y quien nunca marcó nada no se sabe de cuál es (decisión del consejo, para revisar).
 */
export function esDocenteDeCurso(d: { planTipo: unknown; modalidad: unknown; conCursoDelInstituto: boolean }): boolean {
  return tipoDePlan(d.planTipo) === 'aula' || d.conCursoDelInstituto || normalizarModalidad(d.modalidad) === 'curso'
}

export interface CohorteDePublico<P extends PasoDePublico> {
  semana: string
  canal: CanalDeCohorte
  conteos: Record<P, number>
}

const ORDEN: readonly CanalDeCohorte[] = [...CANALES, 'sin-dato']

export function cohortesDePublico<P extends PasoDePublico>(personas: readonly PersonaDelPublico<P>[], pasos: readonly P[]): { total: Record<P, number>; filas: CohorteDePublico<P>[] } {
  const enCero = () => Object.fromEntries(pasos.map((p) => [p, 0])) as Record<P, number>
  const total = enCero()
  const filas = new Map<string, CohorteDePublico<P>>()
  for (const persona of personas) {
    const semana = semanaDeRegistro(persona.registro)
    const canal = canalDeCohorte(persona.canal)
    const clave = `${semana}|${canal}`
    const fila = filas.get(clave) ?? { semana, canal, conteos: enCero() }
    filas.set(clave, fila)
    for (const p of pasos) {
      if (!persona.pasos[p]) continue
      fila.conteos[p]++
      total[p]++
    }
  }
  return { total, filas: [...filas.values()].sort((a, b) => b.semana.localeCompare(a.semana) || ORDEN.indexOf(a.canal) - ORDEN.indexOf(b.canal)) }
}
