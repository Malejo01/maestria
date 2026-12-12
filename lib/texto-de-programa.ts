/**
 * LS335 · Los dos helpers de línea que copiaban `programs/extract` y `programs/guide` (y `normalizeLine`,
 * también `leer-programa-ia`). `isLikelyUnitLine` de `leer-programa-ia` NO es esta: no reconoce «modulo» sin tilde.
 */
export function normalizeLine(line: string): string {
  return line.replace(/\u00A0/g, ' ').replace(/[ \t]+/g, ' ').trim()
}

export function isLikelyUnitLine(line: string): boolean {
  return /^(unidad|unit|m[oó]dulo|modulo|eje|bloque)\s*\d*/i.test(line)
}
