/**
 * AZ1 · La primera vez del alumno: la parte pura.
 *
 * Tres pasos cortos en la primera entrada a /aulas. Al saltearlos o terminarlos
 * no vuelven: la marca vive en `localStorage` con una clave por usuario (sirve
 * para el invitado, que no tiene cuenta, y para quien sí; sin migración). Si el
 * almacenamiento no existe o está bloqueado, no se muestra: es mejor perder la
 * guía que repetirla en cada visita.
 */

export const CLAVE_PRIMERA_VEZ = 'maestria-primera-vez'

type Almacen = Pick<Storage, 'getItem' | 'setItem'>

export function claveDePrimeraVez(usuarioId: string): string {
  return `${CLAVE_PRIMERA_VEZ}:${usuarioId}`
}

export function localAlmacen(): Almacen | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

/** ¿Hay que mostrar los tres pasos? Sólo si hay almacenamiento y todavía no se vieron. */
export function debeMostrarPrimeraVez(almacen: Almacen | null, usuarioId: string): boolean {
  if (!almacen || !usuarioId) return false
  try {
    return almacen.getItem(claveDePrimeraVez(usuarioId)) === null
  } catch {
    return false
  }
}

/** Se terminó o se salteó: no vuelve. */
export function marcarPrimeraVezVista(almacen: Almacen | null, usuarioId: string): void {
  try {
    almacen?.setItem(claveDePrimeraVez(usuarioId), '1')
  } catch {
    // Sin almacenamiento se cierra igual; la próxima vez tampoco se muestra (ver arriba).
  }
}
