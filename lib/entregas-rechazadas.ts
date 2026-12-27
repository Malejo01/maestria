import type { Almacen } from './borrador-cuestionario'
import { ASSIGNMENT_STATE_LABEL } from './classrooms'
import { ERRORES_API, MIS_GRUPOS } from './textos'

/**
 * EQC11.1 · La entrega de una tarea que el servidor rechazó en un reintento de fondo: sin esto se borraba sin que nadie lo viera.
 * Queda en el navegador, por persona, hasta que la lee («Entendido»), cierra sesión o pasa el plazo. Sin respuestas ni nota.
 */
const PREFIJO = 'maestria:rechazado:'

export const DIAS_DE_UN_AVISO_DE_ENTREGA = 30
export const MAXIMO_DE_AVISOS_DE_ENTREGA = 5

export type MotivoDelRechazo = 'vencida' | 'sin_intentos' | 'cerrada' | 'programada' | 'cambiada' | 'no_esta' | 'plazo' | 'otro'

export interface EntregaRechazada {
  /** El `clientAttemptId` del intento. */
  id: string
  titulo?: string
  materia?: string
  /** Cuándo terminó la tarea. */
  terminadoEl: string
  motivo: MotivoDelRechazo
  anotadoEl: string
}

/** De lo que dijo el servidor al motivo. `null`: no se perdió nada (ese resultado ya estaba guardado). */
export function motivoDelRechazo(mensaje: string, codigo?: string): MotivoDelRechazo | null {
  if (mensaje === ERRORES_API.eseResultadoYaSeGuardoDesde) return null
  if (codigo === 'tarea_cambiada') return 'cambiada'
  if (mensaje === ASSIGNMENT_STATE_LABEL.vencida) return 'vencida'
  if (mensaje === ASSIGNMENT_STATE_LABEL.sin_intentos) return 'sin_intentos'
  if (mensaje === ASSIGNMENT_STATE_LABEL.cerrada || mensaje === MIS_GRUPOS.seguimiento.cerradoParaEntregar) return 'cerrada'
  if (mensaje === ASSIGNMENT_STATE_LABEL.programada) return 'programada'
  if (mensaje === ERRORES_API.noEncontramosEsaTareaEnTus || mensaje === ERRORES_API.estaTareaEsParaOtroAlumno) return 'no_esta'
  return 'otro'
}

type AlmacenDeAvisos = Pick<Almacen, 'getItem' | 'setItem' | 'removeItem'> | null

export function leerRechazos(almacen: AlmacenDeAvisos, viewerId: string, ahora: Date = new Date()): EntregaRechazada[] {
  if (!almacen) return []
  try {
    const lista = JSON.parse(almacen.getItem(`${PREFIJO}${viewerId}`) ?? '[]') as unknown
    if (!Array.isArray(lista)) return []
    const desde = ahora.getTime() - DIAS_DE_UN_AVISO_DE_ENTREGA * 86_400_000
    return (lista as EntregaRechazada[]).filter((r) => typeof r?.id === 'string' && typeof r.motivo === 'string' && Date.parse(r.anotadoEl) >= desde)
  } catch {
    return []
  }
}

function escribir(almacen: AlmacenDeAvisos, viewerId: string, lista: EntregaRechazada[]): boolean {
  if (!almacen) return false
  try {
    if (lista.length === 0) almacen.removeItem(`${PREFIJO}${viewerId}`)
    else almacen.setItem(`${PREFIJO}${viewerId}`, JSON.stringify(lista))
    return true
  } catch {
    // Sin poder escribir, queda como antes de este aviso.
    return false
  }
}

/** `false`: no se pudo escribir. */
export function anotarRechazo(almacen: AlmacenDeAvisos, viewerId: string, entrega: Omit<EntregaRechazada, 'anotadoEl'>, ahora: Date = new Date()): boolean {
  const otras = leerRechazos(almacen, viewerId, ahora).filter((r) => r.id !== entrega.id)
  return escribir(almacen, viewerId, [...otras, { ...entrega, anotadoEl: ahora.toISOString() }].slice(-MAXIMO_DE_AVISOS_DE_ENTREGA))
}

export function olvidarRechazo(almacen: AlmacenDeAvisos, viewerId: string, id: string): void {
  const todas = leerRechazos(almacen, viewerId)
  if (todas.some((r) => r.id === id)) escribir(almacen, viewerId, todas.filter((r) => r.id !== id))
}

/** Cierre de sesión: se van todos los de esa persona. */
export function descartarRechazosDe(almacen: AlmacenDeAvisos, viewerId: string): void {
  escribir(almacen, viewerId, [])
}
