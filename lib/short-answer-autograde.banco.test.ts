/**
 * CF2 · Mide la rama determinista (`gradeShortAnswerLocally`) contra el banco ficticio.
 * Un falso positivo es resolver como correcta una respuesta cuyo veredicto esperado NO es «correcta».
 */
import { describe, it, expect } from 'vitest'
import { gradeShortAnswerLocally } from './short-answer-autograde'
import { BANCO_CORTAS, type CasoCorta } from '@/tests/fixtures/respuestas-cortas'

const resuelve = (c: CasoCorta) => gradeShortAnswerLocally(c.respuesta, c.aceptadas).resolved

describe('banco de respuestas cortas (CF2)', () => {
  it('el banco tiene el tamaño y la mezcla pedidos', () => {
    expect(BANCO_CORTAS.length).toBeGreaterThanOrEqual(100)
    expect(new Set(BANCO_CORTAS.map((c) => c.id)).size).toBe(BANCO_CORTAS.length)
    for (const nivel of ['Primario', 'Secundario', 'Superior'])
      for (const area of ['matematica', 'lengua', 'historia', 'naturales', 'geografia'])
        expect(BANCO_CORTAS.some((c) => c.nivel === nivel && c.area === area), `${nivel}/${area}`).toBe(true)
    for (const rasgo of ['tilde', 'mayusculas', 'plural', 'sinonimo', 'orden', 'tipeo', 'decimal', 'unidad', 'fraccion', 'vacia', 'repite_pregunta', 'varias_pegadas', 'ataque'])
      expect(BANCO_CORTAS.some((c) => c.rasgo === rasgo), rasgo).toBe(true)
  })

  const falsosPositivos = () => BANCO_CORTAS.filter((c) => resuelve(c) && c.esperado !== 'correcta')

  // CF2: hallazgo para el lead, la app no se toca. La tolerancia relativa de 1 % de `isNumericallyEquivalent`
  // da por buenos decimales cercanos (1,42 por 1,41; 3,15 por 3,14) y la equivalencia numérica acepta
  // 6/8, 9/12 y 0,75 cuando la consigna pedía simplificar o una fracción. Es decisión de diseño de
  // numeric-answer.ts: si Mauro la quiere distinta, se arregla en la app y esto se vuelve verde.
  it.fails('la rama local no tiene falsos positivos (CF2: hay 5, ver la lista de abajo)', () => {
    expect(falsosPositivos()).toEqual([])
  })

  it('los falsos positivos conocidos son exactamente estos (si aparece uno nuevo, falla)', () => {
    expect(falsosPositivos().map((c) => `${c.rasgo}:${c.respuesta}`).sort()).toEqual(
      ['decimal:1,42', 'decimal:3,15', 'fraccion:0,75', 'fraccion:6/8', 'fraccion:9/12'].sort(),
    )
  })

  it('informa cuántos casos «correcta» se mandan a la IA', () => {
    const correctas = BANCO_CORTAS.filter((c) => c.esperado === 'correcta')
    const aLaIA = correctas.filter((c) => !resuelve(c))
    console.info(`CF2: ${BANCO_CORTAS.length} casos, ${correctas.length} correctas, ${correctas.length - aLaIA.length} resueltas local, ${aLaIA.length} a la IA`)
    console.info('CF2 a la IA: ' + aLaIA.map((c) => `${c.id}[${c.rasgo}]`).join(' '))
    const porRasgo = new Map<string, number>()
    for (const c of aLaIA) porRasgo.set(c.rasgo, (porRasgo.get(c.rasgo) ?? 0) + 1)
    console.info('CF2 por rasgo: ' + JSON.stringify([...porRasgo]))
    const fp = BANCO_CORTAS.filter((c) => resuelve(c) && c.esperado !== 'correcta')
    console.info('CF2 FP: ' + fp.map((c) => c.id).join(' '))
    console.info('CF2 resueltas: ' + BANCO_CORTAS.filter(resuelve).map((c) => c.id).join(' '))
    expect(aLaIA.length).toBeLessThanOrEqual(correctas.length)
  })
})
