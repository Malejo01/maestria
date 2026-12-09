import { codigoValido, normalizarCodigo } from '@/lib/codigos-descuento'

/**
 * BI4 · El código que llega en el link `/preparar?codigo=XXXX` (puro).
 *
 * Viaja en la URL hasta el ingreso (va dentro del `callbackUrl`) y, una vez
 * adentro, queda en `sessionStorage` de esa pestaña hasta que el alumno ve el
 * pase de su materia. Nada de esto decide un descuento: el monto y la validez
 * los calcula siempre el servidor con `validarCodigo`.
 */
export const CLAVE_DEL_CODIGO = 'maestria:codigo-del-link'

/** El código del link, normalizado; null si no viene o no tiene forma de código. */
export function codigoDelLink(valor: unknown): string | null {
  const texto = Array.isArray(valor) ? valor[0] : valor
  if (typeof texto !== 'string') return null
  const codigo = normalizarCodigo(texto)
  return codigoValido(codigo) ? codigo : null
}

type Almacen = Pick<Storage, 'getItem' | 'setItem'>

/** Lo guarda en la pestaña. Un código sin forma de código no se guarda. */
export function guardarCodigo(almacen: Almacen | null | undefined, valor: unknown): string | null {
  const codigo = codigoDelLink(valor)
  if (!codigo || !almacen) return null
  try {
    almacen.setItem(CLAVE_DEL_CODIGO, codigo)
  } catch {
    /* modo privado o almacenamiento lleno: el link sigue funcionando sin el código guardado */
  }
  return codigo
}

export function codigoGuardado(almacen: Almacen | null | undefined): string | null {
  try {
    return codigoDelLink(almacen?.getItem(CLAVE_DEL_CODIGO))
  } catch {
    return null
  }
}

/** A dónde va la persona después de entrar: el paso del programa, con el código si lo hay. */
export function destinoDelPrograma(codigo: string | null): string {
  return codigo ? `/autodidacta?codigo=${encodeURIComponent(codigo)}` : '/autodidacta'
}

/** El ingreso con Google que vuelve a `/preparar` (con el código si lo hay). */
export function linkDeEntrada(codigo: string | null): string {
  const vuelta = codigo ? `/preparar?codigo=${encodeURIComponent(codigo)}` : '/preparar'
  return `/sign-in?rol=alumno&callbackUrl=${encodeURIComponent(vuelta)}`
}
