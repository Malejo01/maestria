import { esTipoDeTrabajo, MINIMO_RESPUESTA, TIPO_DE_TRABAJO_POR_DEFECTO, vigente, type Consigna, type TipoDeTrabajo } from './trabajo-practico'
import type { Almacen } from './borrador-cuestionario'

/**
 * CM1 · El trabajo práctico de «Me preparo solo» a medio hacer, en el dispositivo.
 *
 * Un borrador por persona y materia (`localStorage`, nunca en el servidor). Lleva lo que devolvió `generar`
 * (consignas, firma y `emitidoEn`), el tipo de trabajo, los temas y lo escrito en cada consigna. Vence cuando
 * vence la firma (7 días, CQ3): después la corrección daría 400 y el borrador ya no sirve.
 *
 * Puro (sin `window`): quien lo usa le pasa el `Almacen`, y los tests uno de mentira.
 */

const PREFIJO = 'maestria:trabajo-practico:'

export interface BorradorDelTP {
  version: 1
  programId: number
  temas: string[]
  tipoDeTrabajo: TipoDeTrabajo
  consignas: Consigna[]
  firma: string
  emitidoEn: number
  /** Lo escrito, por id de consigna. */
  textos: Record<string, string>
  actualizadoEl: string
}

/** Una por persona y materia: el invitado del portal lleva su id, así que «No soy {nombre}» no mezcla borradores. */
export function claveDelTP(viewerId: string, programId: number): string {
  return `${PREFIJO}${viewerId}:${programId}`
}

export function armarBorradorDelTP(
  datos: { programId: number; temas: string[]; tipoDeTrabajo?: TipoDeTrabajo; consignas: Consigna[]; firma: string; emitidoEn: number; textos: Record<string, string> },
  { ahora }: { ahora: Date },
): BorradorDelTP {
  return {
    version: 1,
    programId: datos.programId,
    temas: datos.temas,
    tipoDeTrabajo: datos.tipoDeTrabajo ?? TIPO_DE_TRABAJO_POR_DEFECTO,
    consignas: datos.consignas,
    firma: datos.firma,
    emitidoEn: datos.emitidoEn,
    textos: datos.textos,
    actualizadoEl: ahora.toISOString(),
  }
}

const esTexto = (v: unknown): v is string => typeof v === 'string'

function consignaBienFormada(c: unknown): c is Consigna {
  if (!c || typeof c !== 'object') return false
  const x = c as Partial<Consigna>
  return (
    esTexto(x.id) && x.id !== '' && esTexto(x.tema) && esTexto(x.tipo) && esTexto(x.enunciado) && x.enunciado !== '' && esTexto(x.guia) &&
    Array.isArray(x.criterios) && x.criterios.every(esTexto)
  )
}

/** Lee lo guardado. Lo mal formado, sin firma o de otra materia es `null`. */
export function leerBorradorDelTP(crudo: string | null | undefined, programId: number): BorradorDelTP | null {
  if (!crudo) return null
  let dato: unknown
  try {
    dato = JSON.parse(crudo)
  } catch {
    return null
  }
  if (!dato || typeof dato !== 'object') return null
  const b = dato as Partial<BorradorDelTP>
  if (b.version !== 1 || b.programId !== programId) return null
  if (!esTexto(b.firma) || b.firma === '') return null
  if (typeof b.emitidoEn !== 'number' || !Number.isFinite(b.emitidoEn)) return null
  // Como la ruta: de 2 a 4 consignas (un borrador tocado a mano no dibuja una pantalla rara).
  if (!Array.isArray(b.consignas) || b.consignas.length < 2 || b.consignas.length > 4 || !b.consignas.every(consignaBienFormada)) return null
  if (new Set(b.consignas.map((c) => c.id)).size !== b.consignas.length) return null
  if (!Array.isArray(b.temas) || !b.temas.every(esTexto)) return null
  if (!b.textos || typeof b.textos !== 'object' || Array.isArray(b.textos)) return null
  const ids = new Set(b.consignas.map((c) => c.id))
  const textos: Record<string, string> = {}
  for (const [id, texto] of Object.entries(b.textos)) {
    if (!esTexto(texto)) return null
    if (ids.has(id)) textos[id] = texto
  }
  if (!esTexto(b.actualizadoEl)) return null
  return { ...(b as BorradorDelTP), tipoDeTrabajo: esTipoDeTrabajo(b.tipoDeTrabajo) ? b.tipoDeTrabajo : TIPO_DE_TRABAJO_POR_DEFECTO, textos }
}

/** Sirve mientras la firma vale: pasados los 7 días la corrección daría 400. */
export function borradorDelTPVigente(borrador: BorradorDelTP, ahora: number = Date.now()): boolean {
  return vigente(borrador.emitidoEn, ahora)
}

/** «2 de 3 consignas con respuesta»: cuenta la consigna que llega a `MINIMO_RESPUESTA`. */
export function resumenDelTP(borrador: BorradorDelTP): { conRespuesta: number; total: number } {
  const conRespuesta = borrador.consignas.filter((c) => (borrador.textos[c.id] ?? '').trim().length >= MINIMO_RESPUESTA).length
  return { conRespuesta, total: borrador.consignas.length }
}

/** Todo envuelto: un `localStorage` bloqueado o lleno nunca rompe el trabajo. */
export function guardarBorradorDelTP(almacen: Almacen | null, viewerId: string, borrador: BorradorDelTP): boolean {
  if (!almacen) return false
  try {
    almacen.setItem(claveDelTP(viewerId, borrador.programId), JSON.stringify(borrador))
    return true
  } catch {
    return false
  }
}

export function descartarBorradorDelTP(almacen: Almacen | null, viewerId: string, programId: number): void {
  if (!almacen) return
  try {
    almacen.removeItem(claveDelTP(viewerId, programId))
  } catch {
    // Nada que hacer: el peor caso es que la capa vuelva a aparecer.
  }
}

/** El borrador vigente de esta persona y materia; uno vencido o mal formado se borra y da `null`. */
export function cargarBorradorDelTP(almacen: Almacen | null, viewerId: string, programId: number, ahora: number = Date.now()): BorradorDelTP | null {
  if (!almacen) return null
  let crudo: string | null
  try {
    crudo = almacen.getItem(claveDelTP(viewerId, programId))
  } catch {
    return null
  }
  if (crudo === null) return null
  const borrador = leerBorradorDelTP(crudo, programId)
  if (!borrador || !borradorDelTPVigente(borrador, ahora)) {
    descartarBorradorDelTP(almacen, viewerId, programId)
    return null
  }
  return borrador
}
