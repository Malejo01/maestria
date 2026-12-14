/**
 * LS335 · El almacenamiento local del navegador (`localStorage`), o `null` si no hay (servidor, modo privado, bloqueado).
 * Estaba copiado en cinco archivos con el mismo cuerpo.
 */
export type Almacen = Pick<Storage, 'getItem' | 'setItem'>

export function almacenDelNavegador(): Almacen | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}
