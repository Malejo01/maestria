import { UMBRAL_SABIDO } from '@/lib/autodidacta'
import type { DecideNombre } from '@/lib/opiniones'
import type { ResultadoDeExamen } from '@/lib/resultados-de-examen'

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

/**
 * BR8 · ¿Ya contestó «compartir con tu profe»? Sí si alguna vez lo marcó o lo retiró. Quien entró por el link con la
 * casilla sin marcar no dejó nada escrito: para el sistema nunca contestó, y la pantalla se lo pregunta completo.
 */
export function yaRespondio(c: Pick<Consentimiento, 'compartidoEn' | 'retiradoEn'>): boolean {
  return c.compartidoEn !== null || c.retiradoEn !== null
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
  /** COM6a (082): lo que contestó en «¿Cómo te fue?». Ausente o null: no contestó (o no hay 082). */
  respuestaDeExamen?: ResultadoDeExamen | null
  consentimiento: Consentimiento
  /** Cuántos diagnósticos y prácticas hizo: un conteo, que se lee de todos. */
  diagnosticos: number
  practicas: number
  /** El detalle por tema: solo se lee de quienes comparten (el resto llega vacío). */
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

export type ComoTeFue = 'aprobo' | 'no_aprobo' | 'no_rindio' | 'sin_respuesta' | null

export interface AlumnoQueComparte {
  nombre: string
  fechaExamen: string | null
  practicas: number
  progreso: ProgresoDeUnidad[]
  ultimoUso: string | null
  comoTeFue: ComoTeFue
}

/** Con menos que esto de personas que no aceptaron, los números no se muestran sobre todos. */
export const MINIMO_SIN_ACEPTAR = 3

export interface NumerosDelPrograma {
  entraron: number
  /** Cuántos aceptaron compartir (para que se entienda cuántos se ven abajo). */
  aceptaron: number
  /**
   * Sobre quiénes se cuentan los tres números de abajo. Con 1 o 2 personas que no aceptaron, restar los números de los que
   * aceptaron a los de todos las identificaría: entonces se cuentan solo entre los que aceptaron.
   */
  sobre: 'todos' | 'aceptaron'
  hicieronElDiagnostico: number
  practicaronDosOMas: number
  rindieron: number
}

export interface VistaDelPrograma {
  numeros: NumerosDelPrograma
  alumnos: AlumnoQueComparte[]
}

/** COM6a: la respuesta guardada manda; sin respuesta (o sin la 082), lo de siempre: archivada o examen pasado. */
function comoTeFueDe(a: AlumnoCrudo, hoy: string): ComoTeFue {
  if (a.respuestaDeExamen === 'aprobe') return 'aprobo'
  if (a.respuestaDeExamen === 'no_aprobe') return 'no_aprobo'
  if (a.respuestaDeExamen === 'no_rendi') return 'no_rindio'
  return a.archivada ? 'aprobo' : a.fechaExamen && a.fechaExamen.slice(0, 10) < hoy ? 'sin_respuesta' : null
}

/** `hoy` en formato YYYY-MM-DD (Argentina). */
export function armarVistaDelPrograma(unidades: readonly UnidadBase[], alumnos: readonly AlumnoCrudo[], hoy: string): VistaDelPrograma {
  const rindio = (a: AlumnoCrudo) => a.archivada || (a.fechaExamen !== null && a.fechaExamen.slice(0, 10) < hoy)
  const comparten = alumnos.filter((a) => consentimientoVigente(a.consentimiento))
  const sinAceptar = alumnos.length - comparten.length
  const sobre: NumerosDelPrograma['sobre'] = sinAceptar > 0 && sinAceptar < MINIMO_SIN_ACEPTAR ? 'aceptaron' : 'todos'
  const base = sobre === 'aceptaron' ? comparten : alumnos
  const numeros: NumerosDelPrograma = {
    entraron: alumnos.length,
    aceptaron: comparten.length,
    sobre,
    hicieronElDiagnostico: base.filter((a) => a.diagnosticos > 0).length,
    practicaronDosOMas: base.filter((a) => a.practicas >= 2).length,
    rindieron: base.filter(rindio).length,
  }
  return {
    numeros,
    alumnos: comparten
      .map((a): AlumnoQueComparte => ({
        nombre: a.nombre?.trim() || '',
        fechaExamen: a.fechaExamen ? a.fechaExamen.slice(0, 10) : null,
        practicas: a.practicas,
        progreso: progresoPorUnidad(unidades, a.resultados),
        ultimoUso: a.resultados.length ? a.resultados.map((r) => r.creadoEl).sort().at(-1) ?? null : null,
        comoTeFue: comoTeFueDe(a, hoy),
      }))
      .sort((x, y) => x.nombre.localeCompare(y.nombre, 'es')),
  }
}
