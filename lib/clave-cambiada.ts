import { respuestaCorrectaLegible } from '@/lib/programas-compartidos-banco'
import { cantidadDeHuecos, correctaEnTexto } from '@/lib/tipos-moodle'
import type { Question } from '@/lib/types'

/**
 * Lo que decide si una respuesta vale: la correcta por su contenido (sin orden donde el orden no importa) y sus márgenes o
 * exigencias. Vacío si el tipo no tiene (ensayo).
 */
export function clave(q: Question): string {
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

/** EQC13.1 · ¿Cambió la respuesta correcta de alguna pregunta que ya estaba? (por id; las nuevas y las quitadas no cuentan). */
export function cambioAlgunaClave(antes: readonly Question[], despues: readonly Question[]): boolean {
  const guardadas = new Map(antes.map((q) => [String(q.id), q]))
  return despues.some((q) => {
    const vieja = guardadas.get(String(q.id))
    return vieja !== undefined && clave(vieja) !== clave(q)
  })
}
