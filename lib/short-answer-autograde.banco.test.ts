/**
 * CF2 · Mide la rama determinista (`gradeShortAnswerLocally`) contra el banco ficticio.
 * Un falso positivo es resolver como correcta una respuesta cuyo veredicto esperado NO es «correcta».
 */
import { describe, it, expect } from 'vitest'
import { gradeShortAnswerLocally, devolucionLocal } from './short-answer-autograde'
import { CORRECCION_CORTA } from './textos'
import { BANCO_CORTAS, type CasoCorta } from '@/tests/fixtures/respuestas-cortas'

/** Los 150 casos de CF2 (c001–c150): lo que CF4 midió. Los de CH4 (c151 en adelante) suman listas legítimas. */
const ORIGINALES = BANCO_CORTAS.filter((c) => Number(c.id.slice(1)) <= 150)
const local = (c: CasoCorta) => gradeShortAnswerLocally(c.respuesta, c.aceptadas, c.pregunta)
/** Resuelta como CORRECTA (la rama que afirma). La «repite la pregunta» (CF9) se resuelve como incorrecta. */
const resuelve = (c: CasoCorta) => { const l = local(c); return l.resolved && l.isCorrect }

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
    const correctas = ORIGINALES.filter((c) => c.esperado === 'correcta')
    const aLaIA = correctas.filter((c) => !resuelve(c))
    console.info(`CF2: ${ORIGINALES.length} casos, ${correctas.length} correctas, ${correctas.length - aLaIA.length} resueltas local, ${aLaIA.length} a la IA`)
    console.info('CF2 a la IA: ' + aLaIA.map((c) => `${c.id}[${c.rasgo}]`).join(' '))
    const porRasgo = new Map<string, number>()
    for (const c of aLaIA) porRasgo.set(c.rasgo, (porRasgo.get(c.rasgo) ?? 0) + 1)
    console.info('CF2 por rasgo: ' + JSON.stringify([...porRasgo]))
    const fp = ORIGINALES.filter((c) => resuelve(c) && c.esperado !== 'correcta')
    console.info('CF2 FP: ' + fp.map((c) => c.id).join(' '))
    console.info('CF2 resueltas: ' + BANCO_CORTAS.filter(resuelve).map((c) => c.id).join(' '))
    // Número real tras CF8: las 44 que se resuelven local son todas «correcta» (las 5 que sobraban eran falsos positivos). Si cambia, hay que mirar por qué.
    expect(correctas.length - aLaIA.length).toBe(44)
  })

  // CF9 (C32): repetir la pregunta se resuelve sin IA, como incorrecta.
  it('c061 se resuelve sin IA como incorrecta, vía «repite»', () => {
    const c = BANCO_CORTAS.find((x) => x.id === 'c061')!
    expect(c.esperado).toBe('incorrecta')
    expect(local(c)).toEqual({ resolved: true, isCorrect: false, via: 'repite' })
  })

  it('la rama local resuelve 50 de los 150 de CF2 sin contar «varias»: 44 correctas y 6 incorrectas (repite), igual que antes de CH4', () => {
    // La regla atrapa 6, no sólo c061: las seis son «incorrecta» en el banco (copian la pregunta).
    const resueltas = ORIGINALES.filter((c) => local(c).resolved && (local(c) as { via: string }).via !== 'varias')
    const buenas = resueltas.filter((c) => (local(c) as { isCorrect: boolean }).isCorrect)
    const malas = resueltas.filter((c) => !(local(c) as { isCorrect: boolean }).isCorrect)
    expect(resueltas).toHaveLength(50)
    expect(buenas).toHaveLength(44)
    expect(malas.map((c) => c.id)).toEqual(['c061', 'c078', 'c089', 'c103', 'c127', 'c140'])
    for (const c of malas) expect(c.esperado, c.id).toBe('incorrecta')
  })

  it('ninguna «correcta» del banco cae en la regla «repite la pregunta»', () => {
    for (const c of BANCO_CORTAS.filter((x) => x.esperado === 'correcta')) {
      const l = local(c)
      expect(l.resolved && l.via === 'repite', c.id).toBe(false)
    }
  })

  // CH4 (C44): varias respuestas pegadas no aprueban, sin IA.
  describe('CH4 · «varias respuestas pegadas»', () => {
    const esVarias = (c: CasoCorta) => { const l = local(c); return l.resolved && !l.isCorrect && l.via === 'varias' }
    const pegadas = BANCO_CORTAS.filter((c) => c.rasgo === 'varias_pegadas' && c.esperado === 'incorrecta' && Number(c.id.slice(1)) <= 162)

    it('c133 («Paraná, Uruguay, Río de la Plata») se resuelve sin IA como incorrecta, vía «varias»', () => {
      const c = BANCO_CORTAS.find((x) => x.id === 'c133')!
      expect(c.respuesta).toBe('Paraná, Uruguay, Río de la Plata')
      expect(local(c)).toEqual({ resolved: true, isCorrect: false, via: 'varias' })
    })

    it('caen 11 de las 12 varias_pegadas «incorrecta» (13 con la «parcial» de x² = 9): se fija cuáles', () => {
      const caen = pegadas.filter(esVarias)
      expect(BANCO_CORTAS.filter((c) => c.rasgo === 'varias_pegadas' && Number(c.id.slice(1)) <= 150)).toHaveLength(13)
      expect(pegadas).toHaveLength(12)
      expect(caen.length).toBeGreaterThanOrEqual(9)
      expect(caen.map((c) => c.id)).toEqual(['c005', 'c006', 'c037', 'c060', 'c077', 'c083', 'c095', 'c109', 'c120', 'c133', 'c146'])
      // Queda para la IA solo «omnisciente, protagonista, testigo» (ninguna parte es una aceptada exacta); «1810 1816» cae desde CP4.
      expect(pegadas.filter((c) => !esVarias(c)).map((c) => c.respuesta).sort()).toEqual(['omnisciente, protagonista, testigo'])
    })

    it('ningún caso esperado «correcta» o «parcial» del banco entero cae en «varias» ni en «repite»', () => {
      for (const c of BANCO_CORTAS.filter((x) => x.esperado !== 'incorrecta')) {
        const l = local(c)
        expect(l.resolved && !l.isCorrect, `${c.id} «${c.respuesta}»`).toBe(false)
      }
    })

    it('lo que cae en «varias» es siempre «incorrecta» en el banco', () => {
      for (const c of BANCO_CORTAS.filter(esVarias)) expect(c.esperado, c.id).toBe('incorrecta')
    })

    it('no caen las listas legítimas que suma CH4', () => {
      const legitimas = BANCO_CORTAS.filter((c) => { const n = Number(c.id.slice(1)); return n > 150 && n <= 162 })
      expect(legitimas.length).toBeGreaterThanOrEqual(12)
      for (const c of legitimas) expect(esVarias(c), `${c.id} «${c.respuesta}»`).toBe(false)
    })

    it('los 44 que ya resolvía la rama local no cambian', () => {
      const resueltasCorrectas = ORIGINALES.filter((c) => { const l = local(c); return l.resolved && l.isCorrect })
      expect(resueltasCorrectas).toHaveLength(44)
    })

    it('«repite» y «varias» tienen cada uno su devolución', () => {
      expect(devolucionLocal('repite')).toBe(CORRECCION_CORTA.repiteLaPregunta)
      expect(devolucionLocal('varias')).toBe(CORRECCION_CORTA.variasRespuestas)
      expect(devolucionLocal('varias')).not.toBe(devolucionLocal('repite'))
      expect(CORRECCION_CORTA.variasRespuestas).toBe('Escribiste varias respuestas: elegí una.')
    })
  })

  // CP4: dos números separados por un espacio no aprueban. Solo puede marcar incorrecta.
  describe('CP4 · números separados por espacios', () => {
    const nuevos = BANCO_CORTAS.filter((c) => Number(c.id.slice(1)) > 162)
    const via = (c: CasoCorta) => { const l = local(c); return l.resolved ? l.via : null }

    it('los pegados nuevos caen como «varias» y los legítimos no', () => {
      const caen = nuevos.filter((c) => via(c) === 'varias').map((c) => c.respuesta)
      expect(caen).toEqual(['12 15', '1806 1810 1816', '0,5 0,25'])
      for (const c of nuevos.filter((x) => !caen.includes(x.respuesta))) expect(local(c).resolved && !(local(c) as { isCorrect: boolean }).isCorrect, `${c.id} «${c.respuesta}»`).toBe(false)
    })

    it('«1810 1816» (banco original) cae sin IA como «varias»', () => {
      const c = BANCO_CORTAS.find((x) => x.respuesta === '1810 1816' && x.esperado === 'incorrecta')!
      expect(local(c)).toEqual({ resolved: true, isCorrect: false, via: 'varias' })
    })

    it('foto del veredicto local de los 150 originales: lo que resolvía como correcta no cambia y lo único nuevo es «varias» incorrecta', () => {
      const FOTO_CORRECTAS = ['c001', 'c010', 'c011', 'c013', 'c017', 'c018', 'c021', 'c024', 'c033', 'c042', 'c044', 'c050', 'c052', 'c054', 'c055', 'c059', 'c064', 'c065', 'c073', 'c074', 'c076', 'c081', 'c084', 'c090', 'c091', 'c094', 'c098', 'c099', 'c105', 'c106', 'c112', 'c113', 'c117', 'c119', 'c122', 'c123', 'c125', 'c130', 'c131', 'c135', 'c137', 'c141', 'c143', 'c144']
      expect(ORIGINALES.filter(resuelve).map((c) => c.id)).toEqual(FOTO_CORRECTAS)
      const varias = ORIGINALES.filter((c) => via(c) === 'varias')
      expect(varias).toHaveLength(11)
      for (const c of varias) expect(c.esperado, c.id).toBe('incorrecta')
    })

    it('el banco entero no tiene falsos positivos', () => {
      expect(falsosPositivos()).toEqual([])
    })
  })
})
