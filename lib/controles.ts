/**
 * LS404 · Caracteres de control: los C0 (0–31) y DEL, los C1 (127–159) y los separadores de línea y párrafo de Unicode. En un campo
 * de varias líneas se permiten el salto de línea (\n, \r) y la tabulación; en uno de una línea, ninguno.
 *
 * EQC14.1 · Aparte de `lib/texto-de-campo.ts` (que usa Zod) para que las pantallas que sólo limpian un texto no lo bajen.
 */
const CONTROLES_DE_UNA_LINEA = /[\u0000-\u001F\u007F-\u009F\u2028\u2029]/
const CONTROLES_DE_VARIAS_LINEAS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u2028\u2029]/
const CONTROLES_DE_UNA_LINEA_GLOBAL = new RegExp(CONTROLES_DE_UNA_LINEA.source, 'g')
const CONTROLES_DE_VARIAS_LINEAS_GLOBAL = new RegExp(CONTROLES_DE_VARIAS_LINEAS.source, 'g')

export function tieneControles(texto: string, variasLineas = false): boolean {
  return (variasLineas ? CONTROLES_DE_VARIAS_LINEAS : CONTROLES_DE_UNA_LINEA).test(texto)
}

/** El texto sin sus caracteres de control (para lo que la ruta ya limpia en silencio en vez de rechazar). */
export function sinControles(texto: string, variasLineas = false): string {
  return texto.replace(variasLineas ? CONTROLES_DE_VARIAS_LINEAS_GLOBAL : CONTROLES_DE_UNA_LINEA_GLOBAL, '')
}
