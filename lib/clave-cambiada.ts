import { respuestaCorrectaLegible } from '@/lib/programas-compartidos-banco'
import { cantidadDeHuecos, correctaEnTexto } from '@/lib/tipos-moodle'
import type { Question } from '@/lib/types'

/** La respuesta correcta de una pregunta por su contenido, no por su posición; vacía si el tipo no tiene (ensayo). */
function clave(q: Question): string {
  switch (q.type) {
    case 'essay':
      return ''
    case 'gapselect':
    case 'ddwtos':
      return JSON.stringify(q.choices.slice(0, cantidadDeHuecos(q.text)))
    case 'matching':
    case 'ordering':
    case 'calculated':
      return correctaEnTexto(q) ?? ''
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
