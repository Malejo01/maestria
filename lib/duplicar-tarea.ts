/**
 * Ronda W · W2 — Duplicar una tarea para mandarla a otro grupo (o al mismo,
 * con fechas nuevas) sin volver a generar: una copia del cuestionario, con
 * las mismas preguntas, que después se manda como cualquier otra.
 *
 * Puro.
 */

/** "Repaso 1" → "Repaso 1 (copia)"; si ya existe, "(copia 2)", "(copia 3)"… */
export function tituloDeCopia(titulo: string, existentes: readonly string[]): string {
  const base = titulo.replace(/\s*\(copia(?: \d+)?\)$/, '').trim() || 'Tarea'
  const usados = new Set(existentes.map((t) => t.trim()))
  // LS273c: el servidor acepta títulos de hasta 120: se recorta la base para que quepa el sufijo.
  const con = (sufijo: string) => `${base.slice(0, 120 - sufijo.length).trim()}${sufijo}`
  if (!usados.has(con(' (copia)'))) return con(' (copia)')
  for (let n = 2; n < 1000; n++) if (!usados.has(con(` (copia ${n})`))) return con(` (copia ${n})`)
  return con(` (copia ${Date.now()})`)
}

/** Las preguntas de la copia: las mismas, con ids en orden (q1, q2…). */
export function preguntasDeLaCopia(preguntas: unknown): Record<string, unknown>[] {
  if (!Array.isArray(preguntas)) return []
  return preguntas
    .filter((p): p is Record<string, unknown> => typeof p === 'object' && p !== null)
    .map((p, i) => ({ ...p, id: `q${i + 1}` }))
}
