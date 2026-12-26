/**
 * EQB28.2 · Qué curso recibe alumnos nuevos por su link, para que la pantalla no ofrezca uno que la entrada va a
 * rechazar. La regla es la de la entrada (`cursoTieneLugar`); acá no se toca ningún cupo.
 */
import { cursoTieneLugar, type EstadoPlan, type TipoDePlan } from '@/lib/planes'
import type { Modalidad } from '@/lib/modalidad'

/**
 * false solo cuando el plan gratis ya usa su curso en otro. Un curso lleno, un plan pago, exento o vencido y el
 * particular quedan como antes (true).
 */
export function recibePorLink(params: {
  estado: EstadoPlan
  tipo: TipoDePlan
  modalidad: Modalidad | null
  /** Alumnos por código que ya tiene este curso. */
  enEsteCurso: number
  otrosCursosConAlumnos: number
}): boolean {
  if (params.estado !== 'gratis' || params.modalidad === 'particular' || params.enEsteCurso > 0) return true
  return cursoTieneLugar(params)
}

/** Cuántos cursos, sin contar éste, ya tienen alumnos por código. */
export function otrosCursosConAlumnos(porCodigo: ReadonlyMap<number, number>, cursoId: number): number {
  return [...porCodigo].filter(([id, n]) => id !== cursoId && n > 0).length
}

/** El nombre del curso abierto que sí recibe, para decirlo cuando otro no. */
export function cursoQueRecibe(cursos: readonly { name: string; status?: string; recibePorLink?: boolean }[]): string {
  return cursos
    .filter((c) => c.status !== 'closed' && c.recibePorLink !== false)
    .map((c) => c.name)
    .join(' y ')
}
