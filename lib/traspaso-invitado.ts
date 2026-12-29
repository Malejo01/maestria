import { PREFIJO_DE_MATERIA } from '@/lib/borrador-cuestionario'
import { olvidarViewer } from '@/lib/viewer-cliente'

/**
 * BD5 · ¿Se pasó de verdad algo de un invitado a esta cuenta en esta entrada?
 *
 * `/api/student/guest/claim` responde `claimed: true` también cuando la cookie
 * de invitado era válida pero el invitado no tenía nada (una visita a la
 * página de unirse, una prueba vieja). El cartel «Progreso recuperado» solo
 * corresponde si el servidor dice que movió intentos, grupos o resultados (L53, C653).
 */
export function huboTraspasoReal(respuesta: unknown): boolean {
  if (!respuesta || typeof respuesta !== 'object') return false
  const r = respuesta as { claimed?: unknown; movedAttempts?: unknown; movedMemberships?: unknown; movedResults?: unknown }
  if (r.claimed !== true) return false
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
  return n(r.movedAttempts) + n(r.movedMemberships) + n(r.movedResults) > 0
}

/** Cuándo se guardó, para quedarse con el más nuevo; lo que no se puede leer es lo más viejo. */
function guardadoEl(crudo: string | null): number {
  try {
    return Date.parse((JSON.parse(crudo ?? '') as { actualizadoEl: string }).actualizadoEl) || 0
  } catch {
    return 0
  }
}

/** El portal y el dueño eran del invitado: en la cuenta no van. */
function sinLoDelInvitado(crudo: string): string {
  try {
    const borrador = JSON.parse(crudo) as { config?: { duenio?: string; autodidacta?: { portal?: unknown } } }
    delete borrador.config?.duenio
    delete borrador.config?.autodidacta?.portal
    return JSON.stringify(borrador)
  } catch {
    return crudo
  }
}

/**
 * L53 (C652) · Con un traspaso confirmado por el servidor (`claimed` y `borradores`), los cuestionarios a medias de las materias pasan
 * a las claves de la cuenta. Sin reclamo («No soy …», 409, ya reclamado) no se toca nada. Si la cuenta ya tiene uno más nuevo, gana.
 */
export function moverBorradoresDelInvitado(respuesta: unknown): void {
  const r = (respuesta ?? {}) as { claimed?: unknown; traspaso?: unknown; borradores?: { de?: unknown; a?: unknown } }
  if (r.claimed !== true && r.traspaso === undefined) return
  const { de, a } = r.borradores ?? {}
  if (!Array.isArray(de) || typeof a !== 'string' || !a) return
  try {
    const almacen = window.localStorage
    for (const invitado of de) {
      if (typeof invitado !== 'string' || !invitado.startsWith('guest_')) continue
      const origen = `maestria:borrador:${invitado}:${PREFIJO_DE_MATERIA}`
      for (const clave of Object.keys(almacen).filter((c) => c.startsWith(origen))) {
        const crudo = almacen.getItem(clave)
        const destino = `maestria:borrador:${a}:${PREFIJO_DE_MATERIA}${clave.slice(origen.length)}`
        if (crudo && guardadoEl(crudo) > guardadoEl(almacen.getItem(destino))) almacen.setItem(destino, sinLoDelInvitado(crudo))
        almacen.removeItem(clave)
      }
    }
    olvidarViewer()
  } catch {
    // Sin almacenamiento no había nada guardado.
  }
}
