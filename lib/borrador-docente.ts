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

/**
 * «Pedir las que faltan» cuando se cortó o falló a mitad (AS1) y falta alguna.
 * Sin ninguna llegada no se pide «las que faltan»: se reintenta todo.
 */
export function puedeCompletar(estado: EstadoDeLaRevision, total: number, llegaron: number): boolean {
  return (estado === 'cortado' || estado === 'error') && llegaron > 0 && faltantes(total, llegaron) > 0
}

/** Lo que muestra la pantalla de revisión (AS1). */
export type SituacionDeLaRevision = 'generando' | 'fallo-sin-preguntas' | 'fallo-con-algunas' | 'listo'

/**
 * Generando / falló sin ninguna pregunta / falló o se cortó con algunas / listo.
 * «Listo: guardar» es el principal salvo en `fallo-sin-preguntas`, donde es «Reintentar».
 */
export function situacionDeLaRevision(estado: EstadoDeLaRevision, total: number, llegaron: number): SituacionDeLaRevision {
  if (estado === 'generando') return 'generando'
  if (estado === 'error' || estado === 'cortado') {
    if (llegaron === 0) return 'fallo-sin-preguntas'
    if (faltantes(total, llegaron) > 0) return 'fallo-con-algunas'
  }
  return 'listo'
}

/** Sin preguntas y sin generación en curso el principal es «Reintentar», nunca un «guardar» apagado. */
export function principalEsReintentar(estado: EstadoDeLaRevision, llegaron: number): boolean {
  return estado !== 'generando' && llegaron === 0
}
