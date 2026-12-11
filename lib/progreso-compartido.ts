import { UMBRAL_SABIDO } from '@/lib/autodidacta'
import type { DecideNombre } from '@/lib/opiniones'

/**
 * BR3 · Compartir el progreso con el profe: la parte pura (sin base).
 *
 * Dos reglas mandan acá:
 *  1. El detalle por persona (nombre, examen, progreso) existe SOLO para quien tiene el consentimiento vigente.
 *     `armarVistaDelPrograma` ni siquiera arma el detalle de los demás: no hay nada que filtrar después.
 *  2. De todos, sin nombre, solo cantidades.
 */

export interface Consentimiento {
  compartir: boolean
  compartidoEn: string | null
  retiradoEn: string | null
}

/** Vigente: marcó compartir y no lo retiró después (o lo volvió a marcar después de retirarlo). */
export function consentimientoVigente(c: Consentimiento): boolean {
  if (!c.compartir) return false
  if (!c.retiradoEn) return true
  return c.compartidoEn !== null && Date.parse(c.compartidoEn) > Date.parse(c.retiradoEn)
}

export const claveDeConsentimiento = (alumnoId: string, materiaId: number) => `${alumnoId}:${materiaId}`

/** Lo que BR4 esperaba: el nombre aparece solo si ESA materia tiene el consentimiento vigente. */
export function decideNombreDesde(consentimientos: ReadonlyMap<string, Consentimiento>): DecideNombre {
  return (alumnoId, materiaId) => {
    const c = consentimientos.get(claveDeConsentimiento(alumnoId, materiaId))
    return c ? consentimientoVigente(c) : false
  }
}

export type NivelDeProgreso = 'bien' | 'regular' | 'flojo' | 'sin_datos'

/** Con menos de 2 respuestas el tema todavía no tiene datos. */
export function nivelDeProgreso(correctas: number, total: number): NivelDeProgreso {
  if (total < 2) return 'sin_datos'
  const r = correctas / total
  if (r >= UMBRAL_SABIDO) return 'bien'
  if (r >= 0.4) return 'regular'
  return 'flojo'
}

export interface UnidadBase {
  id: string
  name: string
  topics: { id: string; name: string }[]
}
export interface ResultadoCrudo {
  tipo: 'diagnostico' | 'practica' | 'simulacro'
  porTema: { tema: string; correctas: number; total: number }[]
  creadoEl: string
}
export interface AlumnoCrudo {
  userId: string
  nombre: string | null
  fechaExamen: string | null
  archivada: boolean
  consentimiento: Consentimiento
  resultados: ResultadoCrudo[]
}

const normal = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

export interface ProgresoDeUnidad {
  unidad: string
  nivel: NivelDeProgreso
  temas: { tema: string; nivel: NivelDeProgreso }[]
}

export function progresoPorUnidad(unidades: readonly UnidadBase[], resultados: readonly ResultadoCrudo[]): ProgresoDeUnidad[] {
  const suma = new Map<string, { c: number; t: number }>()
  for (const r of resultados) {
    for (const x of r.porTema) {
      const k = normal(x.tema)
      const a = suma.get(k) ?? { c: 0, t: 0 }
      suma.set(k, { c: a.c + x.correctas, t: a.t + x.total })
    }
  }
  return unidades.map((u) => {
    const temas = u.topics.map((t) => ({ tema: t.name, ...(suma.get(normal(t.name)) ?? { c: 0, t: 0 }) }))
    const c = temas.reduce((n, t) => n + t.c, 0)
    const t = temas.reduce((n, x) => n + x.t, 0)
    return { unidad: u.name, nivel: nivelDeProgreso(c, t), temas: temas.map((x) => ({ tema: x.tema, nivel: nivelDeProgreso(x.c, x.t) })) }
  })
}

export type ComoTeFue = 'aprobo' | 'sin_respuesta' | null

export interface AlumnoQueComparte {
  nombre: string
  fechaExamen: string | null
  practicas: number
  progreso: ProgresoDeUnidad[]
  ultimoUso: string | null
  comoTeFue: ComoTeFue
}

export interface NumerosDelPrograma {
  entraron: number
  hicieronElDiagnostico: number
  practicaronDosOMas: number
  rindieron: number
  /** Cuántos aceptaron compartir (para que se entienda cuántos se ven abajo). */
  aceptaron: number
}

export interface VistaDelPrograma {
  numeros: NumerosDelPrograma
  alumnos: AlumnoQueComparte[]
}

/** `hoy` en formato YYYY-MM-DD (Argentina). */
export function armarVistaDelPrograma(unidades: readonly UnidadBase[], alumnos: readonly AlumnoCrudo[], hoy: string): VistaDelPrograma {
  const rindio = (a: AlumnoCrudo) => a.archivada || (a.fechaExamen !== null && a.fechaExamen.slice(0, 10) < hoy)
  const numeros: NumerosDelPrograma = {
    entraron: alumnos.length,
    hicieronElDiagnostico: alumnos.filter((a) => a.resultados.some((r) => r.tipo === 'diagnostico')).length,
    practicaronDosOMas: alumnos.filter((a) => a.resultados.filter((r) => r.tipo === 'practica').length >= 2).length,
    rindieron: alumnos.filter(rindio).length,
    aceptaron: 0,
  }
  const comparten = alumnos.filter((a) => consentimientoVigente(a.consentimiento))
  numeros.aceptaron = comparten.length
  return {
    numeros,
    alumnos: comparten
      .map((a): AlumnoQueComparte => ({
        nombre: a.nombre?.trim() || '',
        fechaExamen: a.fechaExamen ? a.fechaExamen.slice(0, 10) : null,
        practicas: a.resultados.filter((r) => r.tipo === 'practica').length,
        progreso: progresoPorUnidad(unidades, a.resultados),
        ultimoUso: a.resultados.length ? a.resultados.map((r) => r.creadoEl).sort().at(-1) ?? null : null,
        comoTeFue: a.archivada ? 'aprobo' : a.fechaExamen && a.fechaExamen.slice(0, 10) < hoy ? 'sin_respuesta' : null,
      }))
      .sort((x, y) => x.nombre.localeCompare(y.nombre, 'es')),
  }
}
