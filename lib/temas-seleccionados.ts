import { esTemaDeRelleno } from '@/lib/importar-moodle-constantes'

/** `teacher_quizzes.selected_topics` es JSONB de varias versiones: nombres sueltos u objetos con `name`. */
export function temasDe(valor: unknown): string[] {
  if (!Array.isArray(valor)) return []
  return valor
    .filter((t) => !esTemaDeRelleno(t))
    .map((t) => (typeof t === 'string' ? t : typeof t === 'object' && t !== null ? String((t as { name?: unknown }).name ?? '') : ''))
    .map((t) => t.trim())
    .filter(Boolean)
}
