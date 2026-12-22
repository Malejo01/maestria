/**
 * BD3 · LA forma de escribir una nota que ve un alumno o un docente: siempre con
 * su escala. «7,5 de 10». Coma decimal y un decimal; el diez va sin decimal
 * («10 de 10»); sin nota, texto vacío (quien llama decide qué mostrar).
 *
 * Sólo cambia cómo se MUESTRA: el cálculo de la nota es de `lib/answer-grading.ts`.
 * Un porcentaje de aciertos no es una nota y no pasa por acá.
 */

import { formatearNumero } from '@/lib/numeros'

export const ESCALA_DE_NOTA = 10

/** «de 10»: la escala sola, para ponerla chica al lado del número. */
export const ESCALA_TEXTO = `de ${ESCALA_DE_NOTA}`

/** El número de la nota, sin escala («7,5», «10»), para celdas de tabla cuyo encabezado ya dice «(de 10)». '' si no hay nota. */
export function notaSola(nota: number | string | null | undefined): string {
  if (nota === null || nota === undefined || nota === '') return ''
  const n = Number(nota)
  if (!Number.isFinite(n)) return ''
  const redondeada = Math.round(n * 10) / 10
  return redondeada === ESCALA_DE_NOTA ? '10' : formatearNumero(n, { decimales: 1 })
}

export function notaConEscala(nota: number | string | null | undefined): string {
  const sola = notaSola(nota)
  return sola ? `${sola} ${ESCALA_TEXTO}` : ''
}

/** «7,5 sobre 10»: la nota que quedó en un intento, dicha en un aviso (cortas y ensayos). Con coma; '' si no hay nota. */
export function notaEnPantalla(nota: number | string | null | undefined): string {
  if (nota === null || nota === undefined || nota === '') return ''
  const n = Number(nota)
  if (!Number.isFinite(n)) return ''
  return `${String(n).replace('.', ',')} sobre ${ESCALA_DE_NOTA}`
}
