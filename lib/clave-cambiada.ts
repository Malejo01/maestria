import { respuestaCorrectaLegible } from '@/lib/programas-compartidos-banco'
import { cantidadDeHuecos, correctaEnTexto } from '@/lib/tipos-moodle'
import { stableStringify } from '@/lib/stable-json'
import type { Question } from '@/lib/types'

/**
 * Lo que decide si una respuesta vale: la correcta por su contenido (sin orden donde el orden no importa) y sus márgenes o
 * exigencias. Vacío si el tipo no tiene (ensayo).
 */
function clave(q: Question): string {
  switch (q.type) {
    case 'essay':
      return ''
    case 'gapselect':
    case 'ddwtos':
      return JSON.stringify(q.choices.slice(0, cantidadDeHuecos(q.text)))
    case 'multiple_response':
      return JSON.stringify(q.correctAnswers.map((i) => q.options[i]).sort())
    case 'matching':
      return JSON.stringify(q.pairs.map((p) => JSON.stringify([p.left, p.right])).sort())
    case 'short_answer':
      return JSON.stringify([...q.acceptedAnswers].sort())
    case 'ordering':
      return correctaEnTexto(q) ?? ''
    case 'calculated':
      return JSON.stringify([q.correctAnswer, q.tolerance || 0])
    case 'numeric':
      return JSON.stringify([q.correctAnswer, q.tolerance || 0, Boolean(q.fraccion), Boolean(q.exigeIrreducible), Boolean(q.admiteMixto), q.forma ?? ''])
    default:
      return respuestaCorrectaLegible(q)
  }
}

export const texto = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim()
export const lista = (v: unknown): string[] => (Array.isArray(v) ? v.map(texto) : [])
export const iguales = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i])
export const mismos = (a: readonly string[], b: readonly string[]) => iguales([...a].sort(), [...b].sort())

/** ¿Lo que se leía es lo mismo? Lo que cambia en `clave()` queda afuera a propósito. */
export function mismaPregunta(a: Question, b: Question): boolean {
  if (a.type !== b.type || texto(a.question) !== texto(b.question)) return false
  if (stableStringify(a.grafico ?? null) !== stableStringify(b.grafico ?? null)) return false
  switch (a.type) {
    case 'multiple_choice':
    case 'multiple_response':
      return b.type === a.type && iguales(lista(a.options), lista(b.options))
    case 'missing_word':
      return b.type === a.type && texto(a.text) === texto(b.text) && iguales(lista(a.options), lista(b.options))
    case 'gapselect':
    case 'ddwtos':
      return b.type === a.type && texto(a.text) === texto(b.text) && mismos(lista(a.choices), lista(b.choices))
    case 'ordering':
      return b.type === a.type && mismos(lista(a.items), lista(b.items))
    case 'matching':
      return (
        b.type === a.type &&
        iguales(a.pairs.map((p) => texto(p.left)), b.pairs.map((p) => texto(p.left))) &&
        mismos(derechas(a), derechas(b))
      )
    case 'essay':
      return false
    default:
      return true
  }
}

export const derechas = (q: Extract<Question, { type: 'matching' }>) => [...new Set([...q.pairs.map((p) => texto(p.right)), ...lista(q.distractors)])]

/** Sin una correcta usable no se vuelve a corregir nada: quedarían todos mal. */
function tieneClave(q: Question): boolean {
  const enRango = (i: number, n: number) => Number.isInteger(i) && i >= 0 && i < n
  switch (q.type) {
    case 'multiple_choice':
    case 'missing_word':
      return enRango(q.correctAnswer, q.options.length)
    case 'multiple_response':
      return q.correctAnswers.length > 0 && q.correctAnswers.every((i) => enRango(i, q.options.length))
    case 'true_false':
      return typeof q.correctAnswer === 'boolean'
    case 'numeric':
    case 'calculated':
      return Number.isFinite(q.correctAnswer)
    case 'short_answer':
      return q.acceptedAnswers.some((a) => texto(a) !== '')
    default:
      return true
  }
}

export interface ClavesCambiadas {
  /** Las que se pueden volver a corregir: la pregunta nueva, por id. */
  recorregibles: Map<string, Question>
  /** Cuántas cambiaron la respuesta correcta y además el enunciado, las opciones o el tipo: sus notas no se tocan. */
  distintas: number
}

/** Qué preguntas cambiaron de respuesta correcta al guardar (las nuevas y las quitadas no cuentan). */
export function clavesCambiadas(antes: readonly Question[], despues: readonly Question[]): ClavesCambiadas {
  const guardadas = new Map(antes.map((q) => [String(q.id), q]))
  const recorregibles = new Map<string, Question>()
  let distintas = 0
  for (const nueva of despues) {
    const vieja = guardadas.get(String(nueva?.id))
    if (!vieja || nueva.type === 'essay') continue
    try {
      if (clave(vieja) === clave(nueva)) continue
      if (mismaPregunta(vieja, nueva) && tieneClave(nueva)) recorregibles.set(String(nueva.id), nueva)
      else distintas += 1
    } catch {
      // Una pregunta mal armada se guarda como hasta ahora; sus notas no se tocan.
    }
  }
  return { recorregibles, distintas }
}

/** Lo que se le cuenta a la docente después de guardar. */
export interface ResumenDelRecalculo {
  /** Intentos cuya nota cambió. */
  notas: number
  subieron: number
  bajaron: number
  /** Cortas que volvieron a esperar su corrección. */
  porCorregir: number
  /** Respuestas a una versión anterior de la pregunta: quedaron como estaban. */
  quedaron: number
  /** Preguntas en las que también cambió lo que se leía: sus notas quedaron como estaban. */
  distintas: number
}
