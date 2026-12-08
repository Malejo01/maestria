import { describe, expect, it } from 'vitest'
import { alcanzaParaOtro, armarInforme, contextosDistintos, resumirCuestionario, tope, usaOrientacionPorPalabras, PEDIDOS_DE_CONTEXTO, type CuestionarioMedido } from './medir-contexto'

const p = (enunciado: string, usa: boolean, contexto: string, sinVerificar = false) => ({ enunciado, usaJuez: usa, usaPalabras: usa, contexto, sinVerificar })

describe('medir-contexto', () => {
  it('el tope es un tercio hacia abajo', () => {
    expect(tope(10)).toBe(3)
    expect(tope(2)).toBe(0)
  })

  it('la heurística ignora tildes y mayúsculas', () => {
    expect(usaOrientacionPorPalabras('La TENSIÓN en el circuito es de 5 V', PEDIDOS_DE_CONTEXTO[0].palabrasClave)).toBe(true)
    expect(usaOrientacionPorPalabras('Ana compra tres alfajores en el kiosco', PEDIDOS_DE_CONTEXTO[0].palabrasClave)).toBe(false)
  })

  it('cuenta contextos distintos sin las preguntas sin contexto', () => {
    expect(contextosDistintos(['Kiosco', 'kiosco ', 'partido de fútbol', 'sin contexto', ''])).toBe(2)
  })

  it('resume y arma el informe', () => {
    const c: CuestionarioMedido = {
      pedido: 'x', materia: 'Matemática', pedidas: 10, rehechas: 1, descartadas: 0, costoUsd: 0.1,
      preguntas: [p('a', true, 'circuito'), p('b', false, 'kiosco'), p('c', false, 'sin contexto', true)],
    }
    const r = resumirCuestionario(c)
    expect(r).toMatchObject({ n: 3, usan: 1, verificadas: 2, contextos: 2, sinContexto: 1, cumple: true })
    const md = armarInforme([c], { simulado: false, modelos: { generador: 'g', verificador: 'v', juez: 'j' }, gastoUsd: 0.1, fecha: '2026-12-08', topes: 3 })
    expect(md).toContain('**1 de 3**')
    expect(md).toContain('sí cumple')
  })

  it('el tope de gasto se mira antes de empezar un cuestionario', () => {
    expect(alcanzaParaOtro(0, 0, 0, 0)).toBe(false)
    expect(alcanzaParaOtro(0, 1.5, 0, 0)).toBe(true)
    expect(alcanzaParaOtro(1.45, 1.5, 6, 1.45)).toBe(false)
    expect(alcanzaParaOtro(0.2, 0.3, 2, 0.2)).toBe(false)
    expect(alcanzaParaOtro(0.2, 0.4, 2, 0.2)).toBe(true)
  })
})
