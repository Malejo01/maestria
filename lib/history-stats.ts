import type { MejorDeTarea, ReinforceTopic, SubjectModeTotals } from '@/lib/types'

/**
 * Los números de las tarjetas de resumen de /history.
 *
 * Vive acá y no dentro del componente porque es la aritmética que decide qué
 * cree un alumno sobre cómo le está yendo, y equivocarla no rompe nada visible:
 * sale un número plausible y distinto. Eso es exactamente lo que no se puede
 * verificar mirando la pantalla.
 *
 * ─── L6 · Qué cuenta cada número (C18) ──────────────────────────────────────
 *
 * Solo las tareas de un grupo (intentos con `assignment_id`) llevan nota. Por eso:
 *  - `total` («Tareas con nota») cuenta solo los intentos de tareas;
 *  - `notaDeTareas` es el único promedio: sale del mejor intento de cada tarea, nunca de la práctica;
 *  - `practicas` cuenta aparte los intentos sin tarea (práctica libre), que no llevan nota.
 * Antes `total` los sumaba a todos y había un «Promedio de práctica» (SUM(correctas)/SUM(calificadas)) que contradecía a C18.
 */
export interface HistoryStats {
  /** L6 · Intentos de TAREAS (con `assignment_id`) dentro de los filtros, sobre TODO el historial. */
  total: number
  /** L6 · Intentos sin tarea (práctica libre) dentro de los filtros: no llevan nota y se cuentan aparte. */
  practicas: number
  /** Temas distintos pendientes de reforzar. */
  temasAReforzar: number
  /** AK3 · 0-10 de las TAREAS, aparte: un promedio que juntara las dos poblaciones no es la nota ni es la práctica. */
  notaDeTareas: number | null
  /** EQB40.1b · Respuestas sin corregir que pueden cambiar esa nota; solo si hay. */
  porCorregir?: number
}

export function computeHistoryStats(
  totals: SubjectModeTotals[],
  reinforce: ReinforceTopic[],
  subjectFilter: string,
  modeFilter: string,
  mejoresDeTareas: MejorDeTarea[] = [],
): HistoryStats {
  const rows = totals.filter(
    (t) =>
      (subjectFilter === 'all' || t.subject === subjectFilter) &&
      (modeFilter === 'all' || t.mode === modeFilter),
  )

  const sum = (pick: (t: SubjectModeTotals) => number, de: SubjectModeTotals[] = rows) => de.reduce((n, t) => n + pick(t), 0)
  const dePractica = rows.filter((t) => t.deTarea !== true)
  const deTareas = rows.filter((t) => t.deTarea === true)
  // La nota de tareas: el promedio del mejor intento de cada tarea, no la suma de todas las respuestas.
  const deLosFiltros = mejoresDeTareas.filter(
    (t) => (subjectFilter === 'all' || t.subject === subjectFilter) && (modeFilter === 'all' || t.mode === modeFilter),
  )
  const mejores = deLosFiltros.filter((t) => t.graded > 0)

  // L8-0a: lo pendiente cuenta también el de las tareas sin nada calificado todavía (`graded: 0`).
  const porCorregir = deLosFiltros.reduce((n, t) => n + (t.porCorregir ?? 0), 0)

  // Los temas a reforzar no tienen eje de modo —una confusión conceptual no es
  // "teórica" o "práctica"—, así que sólo siguen al filtro de materia.
  //
  // La clave incluye la materia: `topic_id` se deriva del nombre del tema
  // (ver POST /api/user/tips), así que dos materias distintas pueden compartir
  // uno y contarlos como el mismo tema sería subestimar lo que falta.
  const temasAReforzar = new Set(
    reinforce
      .filter((r) => subjectFilter === 'all' || r.subject === subjectFilter)
      .map((r) => `${r.subject}::${r.topicId}`),
  ).size

  return {
    ...(porCorregir > 0 ? { porCorregir } : {}),
    total: sum((t) => t.attempts, deTareas),
    practicas: sum((t) => t.attempts, dePractica),
    temasAReforzar,
    notaDeTareas: mejores.length === 0 ? null : (mejores.reduce((n, t) => n + (t.nota === undefined ? t.correct / t.graded : t.nota / 10), 0) / mejores.length) * 10,
  }
}

/**
 * Las prácticas de «Me preparo solo» que suman a «Prácticas hechas» con los filtros de /history. No tienen modo
 * (teórico, práctico, mixto): solo cuentan con el filtro de modo en «todos»; con otro modo no se pueden clasificar
 * y sumarlas inflaría el número.
 */
export function practicasPersonalesFiltradas(
  practicas: { subject: string; attempts: number }[],
  materia: string,
  modo: string,
): number {
  if (modo !== 'all') return 0
  return practicas.filter((p) => materia === 'all' || p.subject === materia).reduce((n, p) => n + p.attempts, 0)
}
