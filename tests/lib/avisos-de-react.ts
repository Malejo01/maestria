/**
 * LS486 · Avisos de React que delatan un bug del componente. Cada patrón tiene su porqué:
 *  - key: la lista se reconcilia mal (estado cruzado entre filas).
 *  - validateDOMNesting: HTML inválido; en Next rompe la hidratación. `<button>` dentro de `<button>` es además un problema de accesibilidad.
 *  - atributo no booleano / handler desconocido: un prop que va al DOM por error.
 *  - input no controlado → controlado: el valor inicial es `undefined`.
 *  - refs a function components: el ref nunca llega.
 */
const PATRONES: [string, RegExp][] = [
  ['key', /Each child in a list should have a unique "key"/],
  ['anidado', /validateDOMNesting|cannot be a descendant of|cannot contain a nested|cannot be a child of/],
  ['atributo', /for a non-boolean attribute/],
  ['handler', /Unknown event handler property/],
  ['controlado', /changing an uncontrolled input to be controlled|changing a controlled input to be uncontrolled/],
  ['ref', /Function components cannot be given refs/],
]

export function esAvisoDeReactProhibido(texto: string): string | null {
  for (const [tipo, re] of PATRONES) if (re.test(texto)) return tipo
  return null
}

/**
 * Excepciones: archivo de test (sufijo de ruta) → motivo. SOLO PUEDE ACHICARSE: no se agregan, se arregla el componente.
 */
export const EXCEPCIONES: Record<string, string> = {}

export const esExcepcion = (archivo: string) => Object.keys(EXCEPCIONES).some((s) => archivo.replace(/\\/g, '/').endsWith(s))
