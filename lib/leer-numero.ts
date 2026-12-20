/**
 * Leer un número y compararlo con la clave. Puras y sin dependencias (ni base de datos ni SDK de IA):
 * las usan `lib/verificar-pregunta.ts` (servidor) y `lib/validar-claves.ts` (también en la revisión docente, en el cliente).
 */

/** Un número escrito como lo escribiría un modelo: `-3`, `−3`, `1,5`, `3/4`, `2.5e3`, `2,5 × 10^3`. */
export function leerNumero(texto: string): number | null {
  let t = String(texto).trim().replace(/[\u2212\u2013\u2014]/g, '-').replace(/\s+/g, ' ')
  if (!t) return null
  const cientifica = t.match(/^(-?\d+(?:[.,]\d+)?)\s*(?:[x×*·]|\\times|\\cdot)\s*10\s*\^\s*\{?\s*(-?\d+)\s*\}?/iu)
  if (cientifica) {
    const base = Number(cientifica[1].replace(',', '.'))
    const v = base * Math.pow(10, Number(cientifica[2]))
    return Number.isFinite(v) ? v : null
  }
  const fraccion = t.match(/^(-?\d+(?:[.,]\d+)?)\s*\/\s*(-?\d+(?:[.,]\d+)?)/u)
  if (fraccion) {
    const num = Number(fraccion[1].replace(',', '.'))
    const den = Number(fraccion[2].replace(',', '.'))
    return den !== 0 && Number.isFinite(num / den) ? num / den : null
  }
  t = t.replace(/^[^\d-]*/u, '')
  const simple = t.match(/^-?\d+(?:[.,]\d+)?(?:e-?\d+)?/iu)
  if (!simple) return null
  const v = Number(simple[0].replace(',', '.'))
  return Number.isFinite(v) ? v : null
}

/**
 * ¿Dos números son «el mismo» para un cuestionario? Usa la tolerancia de la pregunta; si no hay, dos enteros
 * tienen que ser iguales (226 y 225 no son lo mismo) y con decimales vale un 0,5 % (redondeos).
 */
export function numerosCoinciden(clave: number, respuesta: number, tolerancia?: unknown): boolean {
  const tol = Number(tolerancia)
  if (!(tol > 0) && Number.isInteger(clave) && Number.isInteger(respuesta)) return clave === respuesta
  const margen = Math.max(tol > 0 ? tol : 0, Math.abs(clave) * 0.005, 1e-6)
  return Math.abs(clave - respuesta) <= margen
}
