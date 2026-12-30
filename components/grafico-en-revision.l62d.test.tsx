// @vitest-environment jsdom
/** ux82 · En la revisión y en la tarea impresa el gráfico no crece hasta tener la letra más grande que el enunciado. */
import { cleanup, render } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ExamenImpreso } from '@/components/docente/examen-impreso'
import { GraficoFuncion } from '@/components/grafico-funcion'
import { VistaDePregunta } from '@/components/teacher-quiz-review'

const grafico = { expresiones: ['x'], dominio: [-3, 3] as [number, number] }
const clases = (raiz: Element) => raiz.querySelector('[data-grafico]')!.getAttribute('class')!
/** La letra que queda en pantalla o en papel: unidades × ancho del dibujo / ancho del viewBox. */
const enPixeles = (raiz: Element, ancho: number) => (Number(raiz.querySelector('g[aria-hidden="true"]')!.getAttribute('font-size')) * ancho) / Number(raiz.querySelector('[data-grafico] svg')!.getAttribute('viewBox')!.split(' ')[2])

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('ux82 · el ancho del gráfico', () => {
  it('en la revisión, 320 px: letra de unos 13 px', () => {
    const { container } = render(<VistaDePregunta question={{ id: 'a', type: 'true_false', topic: 't', topicName: 'T', question: 'Pregunta', explanation: 'x', correctAnswer: true, grafico }} />)
    expect(clases(container)).toContain('max-w-xs')
    expect(enPixeles(container, 320)).toBeCloseTo(13.3, 1)
  })
  it('en papel, el dibujo mide 320 px y la letra 12', () => {
    const pregunta = { numero: 1, enunciado: 'Pregunta', correcta: 'a', grafico, papel: { forma: 'opciones', opciones: ['a', 'b'], varias: false } }
    const { container } = render(createElement(ExamenImpreso, { titulo: 't', materia: 'm', temas: [{ tema: 'A', preguntas: [pregunta] }] } as never))
    // 21.5rem = 320 px del dibujo más el pl-6.
    expect(clases(container)).toContain('max-w-[21.5rem]')
    expect(enPixeles(container, 320)).toBeCloseTo(12, 1)
  })
  it('antes de pintar mide el dibujo, no la figura con su sangría', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return { width: this.tagName.toLowerCase() === 'svg' ? 256 : 280 } as DOMRect
    })
    const { container } = render(<GraficoFuncion grafico={grafico} />)
    expect(container.querySelector('g[aria-hidden="true"]')!.getAttribute('font-size')).toBe('15')
  })
})
