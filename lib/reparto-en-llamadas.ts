/**
 * LS409 · Lo máximo que se le pide al modelo en UNA llamada. Con `maxOutputTokens: 8000`, un diagnóstico integral de 27
 * preguntas no entra (cortaba por `length` dos veces y devolvía 502); las tandas de la generación en vivo son de 3–4 y
 * las comunes de 10, que entran de sobra. Un pedido más grande se reparte en llamadas parejas (27 → 9 + 9 + 9).
 */
export const TOPE_POR_LLAMADA = 12

/** LS409 · Cuántas preguntas lleva cada llamada: parejas y ninguna pasa del tope. */
export function repartirEnLlamadas(total: number, tope: number = TOPE_POR_LLAMADA): number[] {
  if (total <= tope) return [total]
  const n = Math.ceil(total / tope)
  const base = Math.floor(total / n)
  const resto = total % n
  return Array.from({ length: n }, (_, i) => base + (i < resto ? 1 : 0))
}
