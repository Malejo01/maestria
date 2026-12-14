/**
 * BD5 · ¿Se pasó de verdad algo de un invitado a esta cuenta en esta entrada?
 *
 * `/api/student/guest/claim` responde `claimed: true` también cuando la cookie
 * de invitado era válida pero el invitado no tenía nada (una visita a la
 * página de unirse, una prueba vieja). El cartel «Progreso recuperado» solo
 * corresponde si el servidor dice que movió intentos o grupos.
 */
export function huboTraspasoReal(respuesta: unknown): boolean {
  if (!respuesta || typeof respuesta !== 'object') return false
  const r = respuesta as { claimed?: unknown; movedAttempts?: unknown; movedMemberships?: unknown }
  if (r.claimed !== true) return false
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
  return n(r.movedAttempts) + n(r.movedMemberships) > 0
}
