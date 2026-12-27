// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

vi.mock('@/components/latex-renderer', () => ({ LaTeXRenderer: ({ content }: { content: string }) => <span data-dibujado="">{content}</span> }))

import { MatchingInput } from './matching-input'
import { OrderingInput } from './ordering-input'
import { GapsInput } from './gaps-input'
import { MissingWordInput } from './missing-word-input'
import { TIPOS_MOODLE_TEXTOS as T } from '@/lib/textos'
import type { GapsQuestion, MatchingQuestion, MissingWordQuestion, OrderingQuestion } from '@/lib/types'

/** EQD7.1 · Nada de `$\frac…$` en crudo: se dibuja, y donde no se puede va en texto. */
const base = { id: 'q1', topic: 't', topicName: 'Fracciones', question: 'x', explanation: '' }
const medio = '$\\frac{1}{2}$'
const octavo = '$\\frac{1}{8}$'
afterEach(cleanup)
const dibujado = (texto: string) => [...document.querySelectorAll('[data-dibujado]')].some((e) => e.textContent?.includes(texto))
/** Lo que queda a la vista sin pasar por el dibujo de fórmulas. */
const crudo = () => {
  const copia = document.body.cloneNode(true) as HTMLElement
  copia.querySelectorAll('[data-dibujado]').forEach((e) => e.remove())
  const nombres = [...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')).join(' ')
  return `${copia.textContent} ${nombres}`
}

describe('fórmulas en ordenar, unir y completar', () => {
  it('ordenar: «En el lugar 1 iba» se dibuja', () => {
    const q = { ...base, type: 'ordering', items: [octavo, medio] } as OrderingQuestion
    render(<OrderingInput question={q} orden={[1, 0]} submitted onChange={() => {}} />)
    expect(dibujado(T.ordenamiento.iba(1, octavo))).toBe(true)
    expect(crudo()).not.toContain('\\frac')
  })

  it('unir: la lista va en texto, el valor no cambia, y la correcta se dibuja', () => {
    const q = { ...base, type: 'matching', pairs: [{ left: medio, right: octavo }, { left: 'b', right: medio }], distractors: [] } as unknown as MatchingQuestion
    const onChange = vi.fn()
    const { rerender } = render(<MatchingInput question={q} selected={[null, null]} submitted={false} onChange={onChange} />)
    const lista = screen.getByRole('combobox', { name: T.emparejamiento.pareja('1/2') }) as HTMLSelectElement
    expect([...lista.options].map((o) => o.textContent).sort()).toEqual([T.emparejamiento.elegir, '1/2', '1/8'].sort())
    fireEvent.change(lista, { target: { value: octavo } })
    expect(onChange).toHaveBeenCalledWith([octavo, null])
    rerender(<MatchingInput question={q} selected={[medio, octavo]} submitted onChange={onChange} />)
    expect(dibujado(T.emparejamiento.correcta(octavo))).toBe(true)
    expect(crudo()).not.toContain('\\frac')
  })

  it('completar con lista: opciones en texto y las correctas dibujadas', () => {
    const q = { ...base, type: 'gapselect', text: 'La mitad es [[1]].', choices: [medio, octavo] } as unknown as GapsQuestion
    render(<GapsInput question={q} elegidas={[1]} submitted onChange={() => {}} />)
    expect([...(screen.getByRole('combobox') as HTMLSelectElement).options].map((o) => o.textContent)).toContain('1/8')
    expect(dibujado(medio)).toBe(true)
    expect(crudo()).not.toContain('\\frac')
  })

  it('arrastrar: palabras y hueco dibujados, y sin hablar de Escape', () => {
    const q = { ...base, type: 'ddwtos', text: 'Van [[1]] y [[2]].', choices: [medio, octavo] } as unknown as GapsQuestion
    render(<GapsInput question={q} elegidas={[0, null]} submitted={false} onChange={() => {}} />)
    const palabra = document.querySelector<HTMLButtonElement>('[data-palabra="1"]')!
    fireEvent.click(palabra)
    expect(dibujado(T.huecos.tocaHueco(octavo))).toBe(true)
    expect(document.body.textContent).not.toContain('Escape')
    expect(crudo()).not.toContain('\\frac')
    // Lo que dice el texto funciona: tocarla de nuevo la suelta.
    fireEvent.click(palabra)
    expect(palabra.getAttribute('aria-pressed')).toBe('false')
    expect(document.querySelector('[role=status]')!.textContent).toBe(T.huecos.anuncio.soltaste('1/8'))
  })

  it('palabra faltante: lo puesto en el hueco se dibuja', () => {
    const q = { ...base, type: 'missing_word', text: 'Es [[1]].', options: [medio, octavo], correctAnswer: 0 } as unknown as MissingWordQuestion
    render(<MissingWordInput question={q} selected={0} submitted={false} onSelect={() => {}} />)
    expect(crudo()).not.toContain('\\frac')
  })
})

it('las correctas con dinero conservan los «$»', () => {
  const q = { ...base, type: 'gapselect', text: '[[1]] y [[2]]', choices: ['$100', '$200'] } as unknown as GapsQuestion
  render(<GapsInput question={q} elegidas={[1, 0]} submitted onChange={() => {}} />)
  expect(document.body.textContent).toContain(T.huecos.correctas(['$100', '$200']))
  expect(document.querySelector('[data-dibujado]')?.textContent ?? '').not.toContain('$100 · $')
})
