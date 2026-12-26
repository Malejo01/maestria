import { destinatarioDeFila, esDelGrupo, visibleParaAlumno, type DestinatarioDeAsignacion } from '@/lib/destinatario'

/** A quién: una persona con cuenta (`userId`) o una invitación que todavía no entró. */
export type DestinoDeLaTarea = { userId: string } | { invitacionId: number }

/** EQB15.3 · ¿Esta asignación ya le llega a esta persona (con cuenta o por su invitación)? */
export function leLlega(asignacion: DestinatarioDeAsignacion, destino: DestinoDeLaTarea): boolean {
  if ('userId' in destino) return visibleParaAlumno(asignacion, destino.userId)
  if (esDelGrupo(asignacion)) return true
  return asignacion.soloInvitacionId === destino.invitacionId || (asignacion.lista?.invitacionIds.includes(destino.invitacionId) ?? false)
}

/** EQB23.1 · Cuántas tareas distintas le esperan: las que le llegan y todavía no vencieron. */
export function cuantasLeEsperan(filas: Record<string, unknown>[], destino: DestinoDeLaTarea, ahora: number): number {
  const vigentes = filas.filter((fila) => {
    const vence = typeof fila.due_at === 'string' ? Date.parse(fila.due_at) : NaN
    return !(vence < ahora) && leLlega(destinatarioDeFila(fila), destino)
  })
  return new Set(vigentes.map((fila) => Number(fila.teacher_quiz_id))).size
}
