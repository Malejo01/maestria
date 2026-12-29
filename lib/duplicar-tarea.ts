/**
 * Ronda W · W2 — Duplicar una tarea para mandarla a otro grupo (o al mismo,
 * con fechas nuevas) sin volver a generar: una copia del cuestionario, con
 * las mismas preguntas, que después se manda como cualquier otra.
 *
 * Puro.
 */

import { sinMarcas } from '@/lib/no-contar'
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

/** La marca, sola o numerada: «(versión anterior)», «(versión anterior 2)»… */
const conMarca = () => new RegExp(` ${MIS_TAREAS.versionAnterior.slice(0, -1).replace(/[()]/g, '\\$&')}(?: \\d+)?\\)$`)

/**
 * EQC12.2 · «Guardar como copia»: el nombre con el que queda el original para no tener dos tareas iguales, o `null` si
 * no hay que tocarlo (la copia ya tiene otro nombre, o el original ya estaba marcado). Los intentos hechos siguen
 * colgando de su asignación, que pasa a la copia: el alumno no ve este agregado.
 * EQC15.2 · `existentes` son los títulos que ya tiene: de la segunda versión en adelante van numeradas.
 */
export function tituloDelOriginal(original: string, copia: string, existentes: readonly string[] = []): string | null {
  const titulo = original.trim()
  if (titulo !== copia.trim() || conMarca().test(titulo)) return null
  const usados = new Set(existentes.map((t) => t.trim()))
  const con = (n: number) => {
    const sufijo = n === 1 ? ` ${MIS_TAREAS.versionAnterior}` : ` ${MIS_TAREAS.versionAnterior.slice(0, -1)} ${n})`
    return `${titulo.slice(0, TOPES_DOCENTE.titulo - sufijo.length).trim()}${sufijo}`
  }
  let n = 1
  while (usados.has(con(n))) n++
  return con(n)
}

/** EQC12.4 · El título para el alumno: sin el agregado que solo le sirve a la docente. */
export function sinMarcaDeVersion(titulo: string): string {
  return titulo.replace(conMarca(), '')
}

/** Las preguntas de la copia: las mismas, con ids en orden (q1, q2…). */
export function preguntasDeLaCopia(preguntas: unknown): Record<string, unknown>[] {
  if (!Array.isArray(preguntas)) return []
  // EQE5.2: la copia nadie la rindió: nace sin «no contar».
  return sinMarcas(preguntas.filter((p): p is Record<string, unknown> => typeof p === 'object' && p !== null)).map((p, i) => ({ ...p, id: `q${i + 1}` }))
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
