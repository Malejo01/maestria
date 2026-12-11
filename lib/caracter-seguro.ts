/**
 * LS286 · El carácter de una entidad numérica (`&#233;`, `&#x1F600;`), o null si el código no es un carácter válido.
 * `String.fromCodePoint` lanza RangeError con un código fuera de 0x10FFFF (o no entero), y un texto que viene de un archivo
 * del usuario no puede tumbar la lectura por eso. Se descartan también 0 y los sustitutos (0xD800–0xDFFF), que no son texto.
 */
export function caracterDeCodigo(codigo: number): string | null {
  if (!Number.isInteger(codigo) || codigo <= 0 || codigo > 0x10ffff) return null
  if (codigo >= 0xd800 && codigo <= 0xdfff) return null
  return String.fromCodePoint(codigo)
}
