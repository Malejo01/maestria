/**
 * LS335 · El almacenamiento del navegador, o `null` si no hay (servidor, modo privado, bloqueado). Con el navegador
 * bloqueándolo, leer la propiedad ya lanza.
 */
export type Almacen = Pick<Storage, 'getItem' | 'setItem'>

function almacen(cual: 'localStorage' | 'sessionStorage'): Storage | null {
  try {
    return typeof window === 'undefined' ? null : (window[cual] ?? null)
  } catch {
    return null
  }
}

/** `localStorage`: queda entre visitas. */
export function almacenDelNavegador(): Storage | null {
  return almacen('localStorage')
}

/** `sessionStorage`: dura lo que la pestaña. */
export function almacenDeSesion(): Storage | null {
  return almacen('sessionStorage')
}
