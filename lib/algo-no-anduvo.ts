/**
 * AM6: la primera vez que alguien ve el botón de reportar, entra como píldora
 * con texto; después es solo el círculo. Qué se vio se recuerda en el
 * navegador. Si el almacenamiento falla, cuenta como primera vez.
 */
export const CLAVE_ALGO_NO_ANDUVO = 'maestria:algo-no-anduvo-visto'

/** Cuánto queda la píldora antes de achicarse. */
export const MS_DE_LA_PILDORA = 3000

/** Con movimiento reducido no hay animación, así que se le da más tiempo para leerla antes de pasar al círculo. */
export const MS_DE_LA_PILDORA_REDUCIDA = 6000

type Almacen = Pick<Storage, 'getItem' | 'setItem'>

function almacenDelNavegador(): Almacen | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

export function esPrimeraVez(almacen: Almacen | null = almacenDelNavegador()): boolean {
  try {
    if (!almacen) return true
    return almacen.getItem(CLAVE_ALGO_NO_ANDUVO) !== '1'
  } catch {
    return true
  }
}

export function marcarComoVisto(almacen: Almacen | null = almacenDelNavegador()): void {
  try {
    almacen?.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
  } catch {
    // Sin almacenamiento, la próxima vez vuelve a entrar como píldora.
  }
}

/** AN5: otra parte de la app (por ejemplo «¿Cómo hago…?») pide abrir el formulario de «Algo no anduvo». */
export const EVENTO_ABRIR_REPORTE = 'maestria:abrir-reporte'
