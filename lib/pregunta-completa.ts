/**
 * L47 · C587: lo mínimo para que una pregunta le pueda llegar a un alumno: el enunciado, lo que se corrige como
 * correcto y ninguna opción en blanco. Lo usan el editor (no aplica) y las rutas de tareas (400). Un borrador puede quedar incompleto.
 * Puro y sin dependencias de server: también lo importa el cliente.
 */
import { normalizeQuestion } from '@/lib/normalize-questions'
import { partesDelTexto } from '@/lib/tipos-moodle'
import { stableStringify } from '@/lib/stable-json'
import { COMPLETAR_PREGUNTA as T } from '@/lib/textos'
import type { Question } from '@/lib/types'

export interface FaltanteDePregunta {
  /** Con él el editor encuentra el control: 'enunciado', 'opcion-1', 'correcta', 'respuesta', 'par-0-left' / 'par-0-right', 'pares', 'items', 'texto', 'palabras', 'formula'. */
  campo: string
  mensaje: string
}

const escrito = (v: unknown) => typeof v === 'string' && v.trim() !== ''
const numero = (v: unknown) => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Number.isFinite(Number(v))
const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const falta = (campo: string, mensaje: string): FaltanteDePregunta => ({ campo, mensaje })

/** Las opciones que ve el alumno: ninguna en blanco (sería un botón vacío), y las marcadas como correctas, que existan. */
function faltaEnLasCorrectas(opciones: unknown[], correctas: unknown[]): FaltanteDePregunta | null {
  const vacia = opciones.findIndex((o) => !escrito(String(o ?? '')))
  if (vacia >= 0) return falta(`opcion-${vacia}`, T.opcion(String.fromCharCode(65 + vacia)))
  if (correctas.length === 0) return falta('correcta', T.correcta)
  for (const c of correctas) {
    const i = Number(c)
    if (!numero(c) || !Number.isInteger(i) || i < 0 || i >= opciones.length) return falta('correcta', T.correcta)
  }
  return null
}

export function faltanteDe(cruda: unknown): FaltanteDePregunta | null {
  if (!cruda || typeof cruda !== 'object') return falta('enunciado', T.enunciado)
  // Las anteriores a la migración 013 no traen `type`.
  const q = normalizeQuestion(cruda as Question) as unknown as Record<string, unknown>
  if (!escrito(q.question)) return falta('enunciado', T.enunciado)

  switch (q.type as Question['type']) {
    case 'multiple_choice':
      return faltaEnLasCorrectas(lista(q.options), [q.correctAnswer])
    case 'multiple_response':
      return faltaEnLasCorrectas(lista(q.options), lista(q.correctAnswers))
    case 'missing_word':
      if (!escrito(q.text)) return falta('texto', T.texto)
      return faltaEnLasCorrectas(lista(q.options), [q.correctAnswer])
    case 'true_false':
      return q.correctAnswer === undefined || q.correctAnswer === null || q.correctAnswer === '' ? falta('correcta', T.correcta) : null
    case 'numeric':
      return numero(q.correctAnswer) ? null : falta('respuesta', T.respuesta)
    case 'short_answer':
      return lista(q.acceptedAnswers).some(escrito) ? null : falta('respuesta', T.respuesta)
    case 'matching': {
      const pares = lista(q.pairs) as { left?: unknown; right?: unknown }[]
      const i = pares.findIndex((p) => !escrito(p?.left) || !escrito(p?.right))
      if (i >= 0) return falta(`par-${i}-${escrito(pares[i]?.left) ? 'right' : 'left'}`, T.par(i + 1))
      return pares.length === 0 || !lista(q.distractors).every(escrito) ? falta('pares', T.par(1)) : null
    }
    case 'ordering': {
      const items = lista(q.items)
      return items.length > 0 && items.every((x) => escrito(String(x))) ? null : falta('items', T.items)
    }
    case 'gapselect':
    case 'ddwtos': {
      if (!escrito(q.text)) return falta('texto', T.texto)
      const palabras = lista(q.choices)
      const huecos = partesDelTexto(String(q.text)).flatMap((p) => (p.tipo === 'hueco' ? [p.hueco] : []))
      const todas = palabras.every((w) => escrito(String(w ?? '')))
      return todas && huecos.length > 0 && huecos.every((n) => n >= 1 && n <= palabras.length) ? null : falta('palabras', T.palabras)
    }
    case 'calculated':
      return escrito(q.formula) ? null : falta('formula', T.formula)
    default:
      // El ensayo no tiene respuesta correcta.
      return null
  }
}

/**
 * «Pregunta 2: completá el enunciado.», o null. `guardadas`: lo que ya estaba así en la tarea y llega igual no traba el
 * resto de la edición (datos viejos).
 */
export function preguntaIncompletaEntre(preguntas: readonly unknown[], guardadas: readonly unknown[] = []): string | null {
  const iguales = new Set(guardadas.map((q) => stableStringify(q)))
  for (const [i, q] of preguntas.entries()) {
    const f = faltanteDe(q)
    if (f && !iguales.has(stableStringify(q))) return T.enLaPregunta(i + 1, f.mensaje)
  }
  return null
}
