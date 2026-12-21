/**
 * BW1b (revisión) · Pedidos de materia que se están leyendo ahora.
 *
 * Los topes del pedido (3 por invitado y 10 por instituto) cuentan borradores YA guardados, y el borrador se guarda recién después
 * de leer el programa con IA. Sin esto, diez pedidos en paralelo pasaban todos el chequeo con la cuenta en 0. Acá se suman los que
 * están en vuelo. Es en memoria y por instancia (mejor esfuerzo): en serverless dos instancias no se ven, pero un mismo navegador
 * suele caer en la misma, y el pool de IA de invitados sigue siendo el tope duro.
 */
const enCurso = new Map<string, number>()

const claves = (institucionId: number, invitadoId: string) => [`i:${institucionId}`, `v:${invitadoId}`] as const

export function pedidosEnCurso(institucionId: number, invitadoId: string): { delInstituto: number; delInvitado: number } {
  const [i, v] = claves(institucionId, invitadoId)
  return { delInstituto: enCurso.get(i) ?? 0, delInvitado: enCurso.get(v) ?? 0 }
}

/** Reserva un lugar para este pedido; devuelve la función que lo libera (llamala una sola vez, en un finally). */
export function reservarPedido(institucionId: number, invitadoId: string): () => void {
  const ks = claves(institucionId, invitadoId)
  for (const k of ks) enCurso.set(k, (enCurso.get(k) ?? 0) + 1)
  let liberado = false
  return () => {
    if (liberado) return
    liberado = true
    for (const k of ks) {
      const n = (enCurso.get(k) ?? 1) - 1
      if (n <= 0) enCurso.delete(k)
      else enCurso.set(k, n)
    }
  }
}
