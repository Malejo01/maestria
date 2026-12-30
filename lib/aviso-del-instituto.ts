import { almacenDelNavegador } from '@/lib/almacen-local'

/**
 * ux68 (L62) · Quien se da de alta desde /institutos (`origen=institutos`) cae en el panel común: la marca, en el navegador, hace
 * que el panel le diga una vez cómo se activa la página del instituto. No es un canal ni se guarda en la cuenta.
 */
const CLAVE = 'maestria_aviso_instituto'

export function anotarQueVieneDeInstitutos(origen: string | null | undefined): void {
  if (origen !== 'institutos') return
  try {
    almacenDelNavegador()?.setItem(CLAVE, '1')
  } catch {
    // Sin almacenamiento no hay aviso en el panel; en /institutos ya lo leyó.
  }
}

export function hayAvisoDelInstituto(): boolean {
  try {
    return almacenDelNavegador()?.getItem(CLAVE) === '1'
  } catch {
    return false
  }
}

export function olvidarElAvisoDelInstituto(): void {
  try {
    almacenDelNavegador()?.removeItem(CLAVE)
  } catch {
    // Sin almacenamiento no había nada.
  }
}
