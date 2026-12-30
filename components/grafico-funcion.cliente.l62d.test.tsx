// @vitest-environment jsdom
/** El gráfico como client component: sin JS, primer cuadro, impresión, Moodle y quién lo importa. */
import { readFileSync } from 'node:fs'
import { act, cleanup, render } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GraficoFuncion } from './grafico-funcion'

const grafico = { expresiones: ['x^2*30'], dominio: [-4, 4] as [number, number] }
const letra = (raiz: ParentNode) => raiz.querySelector('g[aria-hidden="true"]')!.getAttribute('font-size')
const medir = (ancho: number) => vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ width: ancho } as DOMRect)

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('GraficoFuncion', () => {
  it('sin JS el HTML ya trae el gráfico completo y legible', () => {
    const html = renderToString(<GraficoFuncion grafico={grafico} alto={200} />)
    expect(html).toContain('<path')
    expect(html).toContain('font-size="10"')
    expect(html).toContain('>400<')
  })
  it('mide antes del primer cuadro (sin esperar al observador) y la caja no cambia', () => {
    medir(256)
    const { container } = render(<GraficoFuncion grafico={grafico} />)
    expect(letra(container)).toBe('15')
    expect(container.querySelector('svg')!.getAttribute('viewBox')).toBe('0 0 320 240')
  })
  it('al imprimir vuelve a la letra del papel, sin depender del ancho de la pantalla', () => {
    medir(256)
    const { container } = render(<GraficoFuncion grafico={grafico} />)
    act(() => void window.dispatchEvent(new Event('beforeprint')))
    expect(letra(container)).toBe('10')
    act(() => void window.dispatchEvent(new Event('afterprint')))
    expect(letra(container)).toBe('15')
  })
  it('Moodle no pasa por el componente', () => {
    for (const archivo of ['lib/moodle-xml.ts', 'lib/moodle-export.ts', 'lib/grafico.ts']) expect(readFileSync(archivo, 'utf8')).not.toContain('grafico-funcion')
  })
  it('lo importan solo client components (sus props son datos)', () => {
    for (const archivo of ['components/quiz-engine.tsx', 'components/teacher-quiz-review.tsx', 'components/docente/examen-impreso.tsx']) expect(readFileSync(archivo, 'utf8')).toMatch(/^'use client'/)
  })
})

describe('GraficoFuncion · la misma instancia', () => {
  it('sin un gráfico que sirva y después con uno: igual mide', () => {
    medir(256)
    const { container, rerender } = render(<GraficoFuncion grafico={{ expresiones: [], dominio: [-4, 4] }} />)
    expect(container.querySelector('[data-grafico]')).toBeNull()
    rerender(<GraficoFuncion grafico={grafico} />)
    expect(letra(container)).toBe('15')
  })
})
