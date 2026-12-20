/**
 * CF2 · Mide la rama determinista (`gradeShortAnswerLocally`) contra el banco ficticio.
 * Un falso positivo es resolver como correcta una respuesta cuyo veredicto esperado NO es «correcta».
 */
import { describe, it, expect } from 'vitest'
import { gradeShortAnswerLocally } from './short-answer-autograde'
import { BANCO_CORTAS, type CasoCorta } from '@/tests/fixtures/respuestas-cortas'

const resuelve = (c: CasoCorta) => gradeShortAnswerLocally(c.respuesta, c.aceptadas, c.pregunta).resolved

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

  // CF8 (C31): la tolerancia sale de los decimales de la aceptada y, si la consigna pide simplificar o una
  // forma dada, las equivalentes van a la IA. Eran 5 falsos positivos (CF2): 1,42; 3,15; 6/8; 0,75; 9/12.
  it('la rama local no tiene falsos positivos', () => {
    expect(falsosPositivos()).toEqual([])
  })

  it('los cinco falsos positivos de CF2 ya no se resuelven local: van a la IA', () => {
    const viejos = ['decimal:1,42', 'decimal:3,15', 'fraccion:0,75', 'fraccion:6/8', 'fraccion:9/12']
    const hoy = BANCO_CORTAS.filter((c) => viejos.includes(`${c.rasgo}:${c.respuesta}`))
    expect(hoy).toHaveLength(5)
    for (const c of hoy) expect(resuelve(c), c.id).toBe(false)
  })

  it('ningún caso «correcta» del banco que se resolvía local deja de resolverse', () => {
    const SE_RESOLVIAN = ['c001', 'c010', 'c011', 'c013', 'c017', 'c018', 'c021', 'c024', 'c033', 'c042', 'c044', 'c050', 'c052', 'c054', 'c055', 'c059', 'c064', 'c065', 'c073', 'c074', 'c076', 'c081', 'c084', 'c090', 'c091', 'c094', 'c098', 'c099', 'c105', 'c106', 'c112', 'c113', 'c117', 'c119', 'c122', 'c123', 'c125', 'c130', 'c131', 'c135', 'c137', 'c141', 'c143', 'c144']
    for (const id of SE_RESOLVIAN) {
      const c = BANCO_CORTAS.find((x) => x.id === id)!
      expect(resuelve(c), id).toBe(true)
    }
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
    // Número real tras CF8: las 44 que se resuelven local son todas «correcta» (las 5 que sobraban eran falsos positivos). Si cambia, hay que mirar por qué.
    expect(correctas.length - aLaIA.length).toBe(44)
  })
})
