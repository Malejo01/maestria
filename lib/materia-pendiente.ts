import { canonicalGrado, GRADOS_POR_NIVEL } from '@/lib/grado'
import { MIS_ALUMNOS } from '@/lib/textos'

/**
 * AE1 · Materia sin temario («Otra materia»).
 *
 * Es una `teacher_programs` con nombre, nivel y grado y `units = []`. No lleva
 * columna propia: «pendiente» es «todavía no tiene unidades». Subir el programa
 * (AE3) completa las unidades de esa misma fila y la materia pasa a ser normal.
 */

/** Lo que dice la metodología de una materia hasta que se sube el programa. El wizard la vacía al editar. */
export const METODOLOGIA_PENDIENTE = 'Programa pendiente: el docente todavía no lo subió.'

export const NIVELES_DE_MATERIA = ['Primario', 'Secundario', 'Superior'] as const
export type NivelDeMateria = (typeof NIVELES_DE_MATERIA)[number]

export const LARGO_MAXIMO_NOMBRE_DE_MATERIA = 80

/** Verdadero si el programa todavía no tiene unidades (cualquier forma de «vacío»). */
export function esMateriaPendiente(units: unknown): boolean {
  if (units === null || units === undefined) return true
  if (typeof units === 'string') {
    try {
      return esMateriaPendiente(JSON.parse(units))
    } catch {
      return false
    }
  }
  return Array.isArray(units) && units.length === 0
}

export interface DatosDeMateriaPendiente {
  nombre: string
  nivel: NivelDeMateria
  grado: string
}

/** De lo que venga a datos limpios, o el motivo por el que no sirve. Nunca lanza. */
export function leerMateriaPendiente(
  crudo: { nombre?: unknown; nivel?: unknown; grado?: unknown } | null | undefined,
): { ok: true; datos: DatosDeMateriaPendiente } | { ok: false; motivo: 'nombre' | 'nivel' | 'grado' } {
  const nombre = typeof crudo?.nombre === 'string' ? crudo.nombre.trim().replace(/\s+/g, ' ').slice(0, LARGO_MAXIMO_NOMBRE_DE_MATERIA) : ''
  if (!nombre) return { ok: false, motivo: 'nombre' }
  const nivel = (NIVELES_DE_MATERIA as readonly unknown[]).includes(crudo?.nivel) ? (crudo?.nivel as NivelDeMateria) : null
  if (!nivel) return { ok: false, motivo: 'nivel' }
  const grado = typeof crudo?.grado === 'string' ? canonicalGrado(crudo.grado) : ''
  if (!(GRADOS_POR_NIVEL[nivel] as readonly string[]).includes(grado)) return { ok: false, motivo: 'grado' }
  return { ok: true, datos: { nombre, nivel, grado } }
}

/**
 * AE3 · El aviso «Falta el programa de X» de una fila de Mis alumnos o de la
 * ficha: la primera materia pendiente de la lista, o null si no hay ninguna.
 */
export function avisoDeProgramaPendiente(
  materias: readonly { id: number; nombre: string; pendiente: boolean }[],
): { materiaId: number; texto: string } | null {
  const materia = materias.find((m) => m.pendiente)
  return materia ? { materiaId: materia.id, texto: MIS_ALUMNOS.programaPendiente.aviso(materia.nombre) } : null
}
