/** ux79-3 / ux80-1: borde del dominio, punto hueco y rótulos que no digan la respuesta. */
import { describe, expect, it } from 'vitest'
import { BLOQUE_GRAFICO } from './quiz-generation'
import { evaluarFormula } from './evaluar-formula'
import { aFormula, armarGrafico, descripcionDelGrafico, evaluarEn, formatear, letraDeLosEjes, limpiarGrafico, svgDelGrafico, type Grafico } from './grafico'

const hueca: Grafico = { expresiones: ['(x^2-4)/(x-2)'], dominio: [-5, 5], puntos: [{ x: 2, y: 4 }, { x: 0, y: 2 }] }

describe('la curva llega hasta el borde de su dominio', () => {
  it('una raíz arranca en el punto (-4; 2) aunque no caiga en una muestra', () => {
    const geo = armarGrafico({ expresiones: ['2+sqrt(x+4)'], dominio: [-5, 8], puntos: [{ x: -4, y: 2 }] })
    const [x, y] = geo.caminos[0].slice(1).split('L')[0].split(',').map(Number)
    expect(x).toBeCloseTo(geo.puntos[0].cx, 0)
    expect(y).toBeCloseTo(geo.puntos[0].cy, 0)
  })
  it('un polo no suma puntos fuera de escala', () => {
    const geo = armarGrafico({ expresiones: ['1/x'], dominio: [-4, 4] })
    const ys = geo.caminos[0].split(/[ML]/).filter(Boolean).map((p) => Number(p.split(',')[1]))
    expect(Math.max(...ys.map(Math.abs))).toBeLessThan(1000)
  })
})

describe('punto hueco', () => {
  it('donde la función no está definida, el punto va hueco; los demás, llenos', () => {
    const geo = armarGrafico(hueca)
    expect(geo.puntos.map((p) => p.hueco)).toEqual([true, false])
  })
  it('si otra curva sí pasa por ahí, va lleno', () => {
    expect(armarGrafico({ ...hueca, expresiones: ['(x^2-4)/(x-2)', '2x'] }).puntos[0].hueco).toBe(false)
  })
  it('el SVG de Moodle también lo dibuja hueco', () => {
    expect(svgDelGrafico(hueca)).toContain('r="4" fill="white" stroke="currentColor"')
  })
})

describe('los rótulos no dicen la respuesta', () => {
  const etiquetas = (lista: (string | undefined)[]) =>
    limpiarGrafico({ expresiones: ['x'], dominio: [-9, 9], puntos: lista.map((etiqueta, x) => ({ x, y: x, etiqueta })) })!.puntos!.map((p) => p.etiqueta)

  it('quedan los nombres cortos; las palabras se sacan', () => {
    expect(etiquetas(['A', 'P1', "V'", 'discontinuidad evitable', 'inicio', 'raíz', 'máx'])).toEqual(['A', 'P1', "V'", undefined, undefined, undefined, undefined])
  })
  it('un punto sin nombre no escribe sus coordenadas al lado', () => {
    expect(armarGrafico({ expresiones: ['x'], dominio: [-3, 3], puntos: [{ x: 1, y: 1 }] }).puntos[0].etiqueta).toBe('')
  })
})

describe('revisión L63', () => {
  it('la descripción dice cuándo un punto no está incluido', () => {
    expect(descripcionDelGrafico(hueca)).toContain('(2; 4), no incluido')
    expect(descripcionDelGrafico(hueca)).not.toContain('(0; 2), no incluido')
  })
  it('el prompt pide letras como etiqueta y nombra solo funciones que se pueden dibujar', () => {
    expect(BLOQUE_GRAFICO).toContain('solo una letra')
    expect(BLOQUE_GRAFICO).toContain('nunca coordenadas ni palabras')
    const nombradas = [...BLOQUE_GRAFICO.matchAll(/([a-z][a-z0-9]*)\(x\)/g)].map((m) => m[1]).filter((n) => n !== 'f')
    expect(nombradas).toContain('ln')
    for (const nombre of nombradas) expect(evaluarEn(aFormula(`${nombre}(x)`), 0.5), nombre).not.toBeNull()
  })
})

describe('revisión L63 (l40a)', () => {
  it.each([
    ['x^2*30', 3],
    ['-x^2*30', 4],
    ['x^2/32', 3],
  ])('el margen izquierdo entra el rótulo más largo de %s a 360 px', (expresion, caracteres) => {
    const letra = letraDeLosEjes(360, 320)
    expect((letra * 360) / 320).toBeGreaterThanOrEqual(12)
    const geo = armarGrafico({ expresiones: [expresion], dominio: [-4, 4] }, 320, 240, letraDeLosEjes(256, 320))
    const largo = Math.max(...geo.marcasY.map((m) => formatear(m.valor).length))
    expect(largo).toBeGreaterThanOrEqual(caracteres)
    expect(geo.izquierda - 4).toBeGreaterThanOrEqual(largo * 0.6 * letraDeLosEjes(256, 320))
  })
  it('sin medir todavía, la letra y el margen de siempre', () => {
    expect(letraDeLosEjes(null, 320)).toBe(10)
    expect(armarGrafico({ expresiones: ['x'], dominio: [-3, 3] }).izquierda).toBe(28)
  })
  it('la tolerancia de la raíz es solo del gráfico: las calculadas, como antes', () => {
    expect(() => evaluarFormula('sqrt(0.3-3*{x})', { x: 0.1 })).toThrow()
    expect(() => evaluarFormula('pow(0.3-3*{x}, 0.5)', { x: 0.1 })).toThrow()
    expect(evaluarEn(aFormula('sqrt(0.3-3x)'), 0.1)).toBe(0)
  })
  it.each([['x ln(x)'], ['xln(x)'], ['2x sqrt(x)'], ['x log10(x)'], ['(x+1)ln(x)']])('multiplicación implícita con una función: %s', (expresion) => {
    expect(evaluarEn(aFormula(expresion), 2)).not.toBeNull()
  })
  it('números, romanos y mayúsculas juntas son nombres; las palabras no', () => {
    const lista = ['1', '2', '12', 'II', 'IV', 'AB', 'ABC', 'A1', 'inicio', 'fin', 'Raíz', 'ABCD', 'x=2']
    const g = limpiarGrafico({ expresiones: ['x'], dominio: [-20, 20], puntos: lista.slice(0, 8).map((etiqueta, x) => ({ x, y: x, etiqueta })) })!
    expect(g.puntos!.map((p) => p.etiqueta)).toEqual(lista.slice(0, 8))
    const h = limpiarGrafico({ expresiones: ['x'], dominio: [-20, 20], puntos: lista.slice(8).map((etiqueta, x) => ({ x, y: x, etiqueta })) })!
    expect(h.puntos!.map((p) => p.etiqueta)).toEqual([undefined, undefined, undefined, undefined, undefined])
  })
})
