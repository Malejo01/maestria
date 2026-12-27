/**
 * Ronda W · W2 — Duplicar una tarea para mandarla a otro grupo (o al mismo,
 * con fechas nuevas) sin volver a generar: una copia del cuestionario, con
 * las mismas preguntas, que después se manda como cualquier otra.
 *
 * Puro.
 */

import { MIS_TAREAS } from '@/lib/textos'
import { TOPES_DOCENTE } from '@/lib/topes-docente'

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

/**
 * EQC12.2 · «Guardar como copia»: el nombre con el que queda el original para no tener dos tareas iguales, o `null` si
 * no hay que tocarlo (la copia ya tiene otro nombre, o el original ya estaba marcado). Los intentos hechos siguen
 * colgando de su asignación, que pasa a la copia: el alumno no ve este agregado.
 */
export function tituloDelOriginal(original: string, copia: string): string | null {
  const titulo = original.trim()
  const sufijo = ` ${MIS_TAREAS.versionAnterior}`
  if (titulo !== copia.trim() || titulo.endsWith(sufijo)) return null
  return `${titulo.slice(0, TOPES_DOCENTE.titulo - sufijo.length).trim()}${sufijo}`
}

/** EQC12.4 · El título para el alumno: sin el agregado que solo le sirve a la docente. */
export function sinMarcaDeVersion(titulo: string): string {
  const sufijo = ` ${MIS_TAREAS.versionAnterior}`
  return titulo.endsWith(sufijo) ? titulo.slice(0, -sufijo.length) : titulo
}

/** Las preguntas de la copia: las mismas, con ids en orden (q1, q2…). */
export function preguntasDeLaCopia(preguntas: unknown): Record<string, unknown>[] {
  if (!Array.isArray(preguntas)) return []
  return preguntas
    .filter((p): p is Record<string, unknown> => typeof p === 'object' && p !== null)
    .map((p, i) => ({ ...p, id: `q${i + 1}` }))
}

type EnLaLista = { id: number; title: string; mandadas?: unknown }

/**
 * EQC12.2 · «Mis tareas» después de guardar, sin recargar. La respuesta del servidor no dice a quién se mandó: con cambios en el
 * lugar se conserva; con una copia, lo mandado pasa a la copia (como las asignaciones) y el original queda sin mandar.
 */
export function listaDespuesDeGuardar<Q extends EnLaLista>(
  tareas: Q[],
  idEditada: number,
  guardada: Q,
  { copiado, original }: { copiado: boolean; original?: { id: number; title: string } },
): Q[] {
  const mandadas = guardada.mandadas ?? tareas.find((q) => q.id === idEditada)?.mandadas
  const conMandadas = { ...guardada, mandadas }
  if (!copiado) return tareas.map((q) => (q.id === guardada.id ? conMandadas : q))
  return [conMandadas, ...tareas.map((q) => (q.id === idEditada ? { ...q, title: original?.title ?? q.title, mandadas: undefined } : q))]
}
