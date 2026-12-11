/**
 * LS292 · La IP del cliente, una sola vez para todo el servidor (el tope de escrituras y el pedido de código por mail).
 * Primero `x-real-ip`, que pone la plataforma; si falta, la primera de `x-forwarded-for`. Esa lista puede traer lo que
 * el cliente le agregue en un proxy que no la reescriba, y quien la inventa en cada pedido esquivaría el tope por IP.
 * Sin ninguna, `null`: quien necesite un texto (p. ej. «desconocida») lo decide al usarla; no se inventa una IP que
 * juntaría a todos en un mismo balde.
 */
export function ipDelPedido(forwardedFor: string | null | undefined, realIp?: string | null): string | null {
  return realIp?.trim() || forwardedFor?.split(',')[0]?.trim() || null
}
