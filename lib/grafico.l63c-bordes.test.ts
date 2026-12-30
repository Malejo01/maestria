// @vitest-environment jsdom
/** L63 · Casos de borde del gráfico, como especificación: punto hueco, rótulos y coordenadas a la vista. */
import { cleanup, render } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { GraficoFuncion } from '@/components/grafico-funcion'
import { armarGrafico, descripcionDelGrafico, limpiarGrafico, svgDelGrafico, type Grafico } from './grafico'

afterEach(cleanup)

/** El recorrido real: limpiar y armar. */
function punto(expresion: string, dominio: [number, number], x: number, y: number) {
  const g = limpiarGrafico({ expresiones: [expresion], dominio, puntos: [{ x, y }] })
  expect(g, `«${expresion}» se puede dibujar`).not.toBeNull()
  return armarGrafico(g!).puntos[0]
}

describe('punto lleno o hueco', () => {
  it.each<[string, string, [number, number], number, number]>([
    ['el extremo de una raíz, con 0.3 - 3·0.1 apenas negativo', 'sqrt(0.3-3x)', [-3, 0.1], 0.1, 0],
    ['el extremo de una raíz, escrito con 8 decimales (apenas afuera)', 'sqrt(2-x^2)', [-1.4, 1.5], 1.41421357, 0],
    ['el extremo de una raíz que cae justo', 'sqrt(x-2)', [0, 8], 2, 0],
    ['cerca de una asíntota', '1/(x-2)', [-2, 6], 2.01, 100],
    ['sobre una asíntota, lejos de la curva', '1/x', [-4, 4], 0, 1],
  ])('lleno: %s', (_caso, expresion, dominio, x, y) => {
    expect(punto(expresion, dominio, x, y).hueco).toBe(false)
  })

  it.each<[string, string, [number, number], number, number]>([
    ['discontinuidad evitable', '(x^2-1)/(x-1)', [-3, 4], 1, 2],
    ['la misma, escrita con ²', '(x²-1)/(x-1)', [-3, 4], 1, 2],
    ['x·ln(x) en 0', 'x·ln(x)', [0, 4], 0, 0],
    ['x·log(x) en 0', 'x*log(x)', [0, 4], 0, 0],
  ])('hueco: %s', (_caso, expresion, dominio, x, y) => {
    expect(punto(expresion, dominio, x, y).hueco).toBe(true)
  })
})

describe('rótulos', () => {
  const rotulo = (etiqueta: string) => limpiarGrafico({ expresiones: ['x'], dominio: [-3, 3], puntos: [{ x: 1, y: 1, etiqueta }] })!.puntos![0].etiqueta

  it.each(['A', 'P1', 'P₁', 'P_1', 'α', "V'"])('un nombre se conserva: %s', (etiqueta) => {
    expect(rotulo(etiqueta)).toBe(etiqueta)
  })
  it.each(['raíz', 'inicio', 'discontinuidad'])('una palabra que dice la respuesta se saca: %s', (etiqueta) => {
    expect(rotulo(etiqueta)).toBeUndefined()
  })
})

describe('un punto sin nombre no muestra sus coordenadas; el lector de pantalla sí las tiene', () => {
  const g: Grafico = { expresiones: ['x'], dominio: [-3, 3], puntos: [{ x: 1.37, y: 2.63 }] }
  const COORDENADA = /1,37|2,63/
  const visible = (raiz: Element) => [...raiz.querySelectorAll('text, title')].map((n) => n.textContent ?? '')

  it('en la app: ni texto ni <title> (el que se ve al pasar el mouse)', () => {
    const { container, getByRole } = render(createElement(GraficoFuncion, { grafico: g }))
    for (const texto of visible(container)) expect(texto).not.toMatch(COORDENADA)
    expect(getByRole('img').getAttribute('aria-label')).toContain('(1,37; 2,63)')
  })
  it('en el SVG de Moodle: igual', () => {
    const svg = new DOMParser().parseFromString(svgDelGrafico(g), 'image/svg+xml').documentElement
    for (const texto of visible(svg)) expect(texto).not.toMatch(COORDENADA)
    expect(svg.getAttribute('aria-label')).toContain('(1,37; 2,63)')
  })
  it('la descripción en texto las dice', () => {
    expect(descripcionDelGrafico(g)).toContain('(1,37; 2,63)')
  })
})
