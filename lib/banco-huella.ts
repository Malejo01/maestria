/**
 * AP3 · La huella de una pregunta guardada (columna `huella` de la 061). Sólo servidor:
 * usa `node:crypto`, por eso vive aparte de `banco-guardadas.ts` (que se importa desde el cliente).
 *
 * Hash del enunciado normalizado COMPLETO + el tipo + las opciones normalizadas:
 * dos preguntas con el mismo enunciado y distintas opciones no chocan.
 */
import { createHash } from 'node:crypto'
import { contenidoParaComparar, normalizeQuestionText } from '@/lib/question-dedup'

export function huellaDePregunta(p: Record<string, unknown>): string {
  const opciones = Array.isArray(p.options) ? p.options.map((o) => normalizeQuestionText(String(o))) : []
  const base = JSON.stringify([String(p.type ?? ''), normalizeQuestionText(contenidoParaComparar(p as never)), opciones])
  return createHash('sha1').update(base).digest('hex')
}
