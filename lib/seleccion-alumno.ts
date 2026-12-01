import type { Question } from '@/lib/types'
import type { AnswerSelection } from '@/components/quiz-answer-inputs'

const normal = (t: string | null | undefined) => (t ?? '').replace(/\s+/g, ' ').trim()

/**
 * Lleva una selección hecha sobre la pregunta del alumno (con los elementos
 * barajados) al orden de la pregunta completa. Sólo cambian `ordering` y
 * `gapselect`/`ddwtos`: son los únicos cuya selección son índices dentro de una
 * lista que el servidor baraja. Con elementos repetidos se toma el primero que
 * no se usó (valen lo mismo).
 */
export function seleccionAlEspacioCompleto(publica: Question, completa: Question, seleccion: AnswerSelection): AnswerSelection {
  if (publica.type === 'ordering' && completa.type === 'ordering' && seleccion.type === 'ordering') {
    const usados = new Set<number>()
    const orden = seleccion.value.map((i) => indiceSinUsar(completa.items, publica.items[i], usados))
    return { type: 'ordering', value: orden }
  }
  if (
    (publica.type === 'gapselect' || publica.type === 'ddwtos') &&
    (completa.type === 'gapselect' || completa.type === 'ddwtos') &&
    (seleccion.type === 'gapselect' || seleccion.type === 'ddwtos')
  ) {
    const usados = new Set<number>()
    const elegidas = seleccion.value.map((i) => (i === null ? null : indiceSinUsar(completa.choices, publica.choices[i], usados)))
    return { type: seleccion.type, value: elegidas }
  }
  return seleccion
}

/** El índice de `texto` en `lista` que no esté en `usados` (y lo marca); -1 si no está. */
function indiceSinUsar(lista: readonly string[], texto: string | undefined, usados: Set<number>): number {
  if (texto === undefined) return -1
  const buscado = normal(texto)
  const indice = lista.findIndex((t, i) => !usados.has(i) && normal(t) === buscado)
  if (indice >= 0) usados.add(indice)
  return indice
}
