import { distributeQuestionCounts, type QuestionTypeMix } from './question-mix'
import type { QuestionType } from './types'

/**
 * LS409c · La mezcla por tipo de un pedido que se reparte en varias llamadas.
 *
 * Si cada parte recalculara la mezcla sobre SU tamaño (20 = 10 + 10, cada una 4/3/2/1), el total se desvía de lo que
 * pidió el programa o eligió el usuario (8/6/4/2 en vez de 10/5/4/1). La distribución se calcula UNA vez sobre el total
 * (`distributeQuestionCounts`, la misma que usa una sola llamada) y se reparte entre las partes por resto mayor: la suma
 * por tipo da exactamente la del total y cada parte suma exactamente su tamaño. Una parte nunca recibe un tipo en cero.
 */
export function repartirMezclaEnPartes(mezcla: QuestionTypeMix | undefined, total: number, partes: readonly number[]): Array<Partial<Record<QuestionType, number>>> | undefined {
  if (partes.length <= 1) return undefined
  const cuotas = distributeQuestionCounts(mezcla, total)
  if (cuotas.length === 0) return undefined
  return repartirConteos(Object.fromEntries(cuotas.map((c) => [c.type, c.count])) as Partial<Record<QuestionType, number>>, partes)
}

/** Reparte conteos por tipo (cuya suma es la de `partes`) entre las partes, por resto mayor. */
export function repartirConteos(conteos: Partial<Record<QuestionType, number>>, partes: readonly number[]): Array<Partial<Record<QuestionType, number>>> {
  const tipos = Object.keys(conteos) as QuestionType[]
  const total = partes.reduce((a, b) => a + b, 0)
  const resultado = partes.map(() => ({}) as Partial<Record<QuestionType, number>>)
  const cupo = [...partes]
  const falta = new Map<QuestionType, number>()
  const celdas: Array<{ parte: number; tipo: QuestionType; resto: number }> = []
  for (const tipo of tipos) {
    const c = conteos[tipo] ?? 0
    let dado = 0
    partes.forEach((s, i) => {
      const exacto = total > 0 ? (c * s) / total : 0
      const base = Math.floor(exacto)
      if (base > 0) resultado[i][tipo] = base
      cupo[i] -= base
      dado += base
      celdas.push({ parte: i, tipo, resto: exacto - base })
    })
    falta.set(tipo, c - dado)
  }
  celdas.sort((a, b) => b.resto - a.resto || a.parte - b.parte)
  // Cada vuelta reparte de a una: ninguna celda tiene tope propio, así que con cupos y faltantes iguales siempre alcanza.
  let avanzo = true
  while (avanzo) {
    avanzo = false
    for (const celda of celdas) {
      if ((falta.get(celda.tipo) ?? 0) > 0 && cupo[celda.parte] > 0) {
        resultado[celda.parte][celda.tipo] = (resultado[celda.parte][celda.tipo] ?? 0) + 1
        falta.set(celda.tipo, (falta.get(celda.tipo) ?? 0) - 1)
        cupo[celda.parte]--
        avanzo = true
      }
    }
  }
  return resultado
}
