import { VIGENCIA_DE_LA_FIRMA_MS, type Consigna } from './trabajo-practico'
import { borrarFotosDeCookie } from './autodidacta-progreso'
import { olvidarViewer } from './viewer-cliente'

/**
 * BW5 · El borrador del trabajo práctico, en el navegador (no hay tabla de borradores).
 * Guarda las consignas armadas junto con lo escrito: así recargar no gasta otra práctica ni cambia las consignas.
 * Las consignas vencen cuando vence su firma (7 días, CQ3: lo dice el servidor al corregir), y el borrador con ellas.
 */
export const VIGENCIA_MS = VIGENCIA_DE_LA_FIRMA_MS
const PREFIJO = 'maestria:tp-borrador:'

export interface BorradorTp {
  version: 1
  consignas: Consigna[]
  textos: Record<string, string>
  firma: string
  emitidoEn: number
  guardadoEn: number
}

export type EstadoDeConsigna = 'sin_empezar' | 'empezada' | 'lista'

function huella(texto: string): string {
  let h = 5381
  for (let i = 0; i < texto.length; i++) h = ((h * 33) ^ texto.charCodeAt(i)) >>> 0
  return h.toString(36)
}

/** Una clave por materia, tipo de trabajo y temas elegidos. */
export function claveDelBorrador(materiaId: number, tipoDeTrabajo: string | undefined, temas: string[]): string {
  return `${PREFIJO}${materiaId}:${tipoDeTrabajo ?? 'variado'}:${huella([...temas].sort().join('|'))}`
}

/** El mínimo que muestra la pantalla: 5 palabras. Además tiene que llegar al mínimo de caracteres del servidor, para no aceptar lo que él rechaza. */
export const MINIMO_PALABRAS = 5

export function contarPalabras(texto: string): number {
  const t = texto.trim()
  return t ? t.split(/\s+/).length : 0
}

/** «Lista» pide las dos cosas: `minimoDeCaracteres` (el del servidor) y `MINIMO_PALABRAS`. */
export function estadoDeConsigna(texto: string, minimoDeCaracteres: number): EstadoDeConsigna {
  const largo = texto.trim().length
  if (largo === 0) return 'sin_empezar'
  return largo >= minimoDeCaracteres && contarPalabras(texto) >= MINIMO_PALABRAS ? 'lista' : 'empezada'
}

export function armarBorrador(d: { consignas: Consigna[]; textos: Record<string, string>; firma: string; emitidoEn: number; ahora: number }): BorradorTp {
  return { version: 1, consignas: d.consignas, textos: d.textos, firma: d.firma, emitidoEn: d.emitidoEn, guardadoEn: d.ahora }
}

export function leerBorrador(almacen: Pick<Storage, 'getItem'> | null, clave: string, ahora: number): BorradorTp | null {
  try {
    const crudo = almacen?.getItem(clave)
    if (!crudo) return null
    const b = JSON.parse(crudo) as Partial<BorradorTp>
    if (b.version !== 1 || !Array.isArray(b.consignas) || b.consignas.length === 0 || !b.textos || typeof b.textos !== 'object') return null
    if (typeof b.guardadoEn !== 'number' || ahora - b.guardadoEn > VIGENCIA_MS) return null
    if (!b.consignas.every((c) => c && typeof c.id === 'string' && typeof c.enunciado === 'string' && Array.isArray(c.criterios))) return null
    return { version: 1, consignas: b.consignas, textos: b.textos, firma: String(b.firma ?? ''), emitidoEn: Number(b.emitidoEn ?? 0), guardadoEn: b.guardadoEn }
  } catch {
    return null
  }
}

/**
 * DA2 · Borra todos los borradores del TP de este navegador (y solo ellos). El borrador no lleva id de persona: en una compu
 * compartida, «No soy…» y cerrar sesión no pueden dejar lo que escribió la persona anterior.
 * P3-18: tampoco las cookies `maestria_foto_*`, la copia de cómo iba en cada tema que usa «Qué cambió».
 */
export function borrarBorradoresDelNavegador(almacen?: Pick<Storage, 'length' | 'key' | 'removeItem'> | null): void {
  // EQC6.6: se llama justo cuando alguien sale sin recargar: tampoco queda recordado quién era.
  try {
    olvidarViewer()
  } catch {}
  try {
    if (typeof document !== 'undefined') borrarFotosDeCookie(document)
  } catch {
    // Sin cookies (marco aislado) no hay nada que borrar.
  }
  try {
    const a = almacen === undefined ? (typeof window === 'undefined' ? null : window.localStorage) : almacen
    if (!a) return
    const claves: string[] = []
    for (let i = 0; i < a.length; i++) {
      const k = a.key(i)
      if (k && k.startsWith(PREFIJO)) claves.push(k)
    }
    for (const k of claves) a.removeItem(k)
  } catch {
    // Sin almacén no hay nada que borrar.
  }
}
