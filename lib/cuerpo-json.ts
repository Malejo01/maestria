/**
 * Leer el cuerpo de un pedido sin que un cuerpo roto termine en un 500.
 *
 * `await req.json()` tira si el cuerpo está vacío o no es JSON; si la ruta lo
 * tenía dentro de un `try`, eso caía en el catch general y respondía 500 (y a
 * veces después de abrir uso de IA o de tocar la base). Con esto la ruta
 * responde 400 antes de hacer nada. `tests/cuerpo-json-en-rutas.test.ts` exige
 * que ninguna ruta lea el cuerpo de otra forma.
 */

export const PEDIDO_ILEGIBLE = 'No pudimos leer el pedido. Probá de nuevo.'

/**
 * El cuerpo como objeto, o `null` si está vacío, no es JSON o no es un objeto
 * (un arreglo, un número o un texto suelto tampoco sirven). El tipo es laxo a
 * propósito: cada ruta valida los campos que usa.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- el tipo es laxo a propósito (arriba): cada ruta valida los campos que usa; `unknown` la obligaría a castear en las ~100 rutas
export async function leerCuerpoJson(req: Request): Promise<any> {
  const cuerpo: unknown = await req.json().catch(() => null)
  return typeof cuerpo === 'object' && cuerpo !== null && !Array.isArray(cuerpo) ? cuerpo : null
}

/** La respuesta para un cuerpo ilegible: 400 con un texto amable. */
export function pedidoIlegible(extra: Record<string, unknown> = {}): Response {
  return Response.json({ ...extra, error: PEDIDO_ILEGIBLE }, { status: 400 })
}
