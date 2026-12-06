/**
 * AM5 · Un cuestionario generado se guarda como BORRADOR hasta que el docente
 * toca «Listo: guardar» (migración 058, `teacher_quizzes.borrador`). Esto es la
 * parte pura; lo que toca la base está en lib/borrador-docente-server.ts.
 */

/** Lo que dice la fila de `teacher_quizzes` (leída con to_jsonb: sin la 058 no trae nada). */
export function esBorrador(valor: unknown): boolean {
  return valor === true || valor === 'true' || valor === 't'
}

/** Un borrador no se asigna, no se comparte, no se duplica: nunca le llega a un alumno. */
export function sePuedeAsignar(fila: { borrador?: unknown } | null | undefined): boolean {
  return !esBorrador(fila?.borrador)
}

export type EstadoDeLaRevision = 'generando' | 'listo' | 'cortado' | 'error'

/** Cuántas preguntas faltan para llegar al total pedido (nunca negativo). */
export function faltantes(total: number, llegaron: number): number {
  return Math.max(0, total - llegaron)
}

/** «Completar las que faltan» sólo cuando se cortó y falta alguna. */
export function puedeCompletar(estado: EstadoDeLaRevision, total: number, llegaron: number): boolean {
  return estado === 'cortado' && faltantes(total, llegaron) > 0
}
