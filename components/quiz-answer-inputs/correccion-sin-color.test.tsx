// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { GapsInput } from './gaps-input'
import { MatchingInput } from './matching-input'
import { MultipleResponseInput } from './multiple-response-input'
import { OrderingInput } from './ordering-input'
import type { GapsQuestion, MatchingQuestion, MultipleResponseQuestion, OrderingQuestion } from '@/lib/types'

vi.mock('@/components/latex-renderer', () => ({ LaTeXRenderer: ({ content }: { content: string }) => <span>{content}</span> }))

afterEach(cleanup)

/**
 * LS352 · Con la respuesta enviada, qué estuvo bien y qué no se dice con palabras (nombre accesible o texto oculto), no sólo con el
 * color o el ícono. La opción múltiple y verdadero/falso ya lo hacían; acá, el resto de los tipos que corrigen elemento por elemento.
 */
describe('corrección dicha con palabras', () => {
  it('varias correctas: la marcada que acertó dice «correcta» y la marcada que sobraba, «la marcaste y no era correcta»', () => {
    const q: MultipleResponseQuestion = { id: 'q', type: 'multiple_response', topic: 't', topicName: 't', question: '¿Cuáles?', options: ['Se aprende', 'Es innata', 'Se comparte'], correctAnswers: [0, 2], explanation: '' }
    render(<MultipleResponseInput question={q} selected={[0, 1]} submitted onChange={() => {}} />)
    expect(screen.getByRole('checkbox', { name: /Se aprende.*\(correcta\)/ })).toBeTruthy()
    expect(screen.getByRole('checkbox', { name: /Es innata.*\(la marcaste y no era correcta\)/ })).toBeTruthy()
    // La que faltó ya tenía su texto visible; la que no se marcó ni correspondía no dice nada.
    expect(screen.getByRole('checkbox', { name: /Se comparte/ }).textContent).toContain('Era correcta y no la marcaste')
  })

  it('ordenamiento: cada elemento dice si quedó en su lugar', () => {
    const q: OrderingQuestion = { id: 'q', type: 'ordering', topic: 't', topicName: 't', question: 'Ordená', items: ['Paleolítico', 'Neolítico', 'Edad de los metales'], explanation: '' }
    render(<OrderingInput question={q} orden={[1, 0, 2]} submitted onChange={() => {}} />)
    const filas = screen.getAllByRole('listitem')
    expect(filas[0].textContent).toContain('(incorrecto)')
    expect(filas[1].textContent).toContain('(incorrecto)')
    expect(filas[2].textContent).toContain('(bien)')
  })

  it('emparejamiento: la lista de cada elemento dice si estuvo bien', () => {
    const q: MatchingQuestion = { id: 'q', type: 'matching', topic: 't', topicName: 't', question: 'Uní', pairs: [{ left: 'Geertz', right: 'Descripción densa' }, { left: 'Malinowski', right: 'Observación participante' }], distractors: [], explanation: '' }
    render(<MatchingInput question={q} selected={['Descripción densa', 'Descripción densa']} submitted onChange={() => {}} />)
    expect(screen.getByRole('combobox', { name: /Geertz.*\(bien\)/ })).toBeTruthy()
    expect(screen.getByRole('combobox', { name: /Malinowski.*\(incorrecto\)/ })).toBeTruthy()
  })

  it('completar huecos (listas y arrastrar): cada hueco dice si estuvo bien', () => {
    const base: Omit<GapsQuestion, 'type'> = { id: 'q', topic: 't', topicName: 't', question: 'Completá', text: 'Si sube el [[1]], baja la [[2]].', choices: ['precio', 'cantidad', 'oferta'], explanation: '' }
    const { unmount } = render(<GapsInput question={{ ...base, type: 'gapselect' }} elegidas={[0, 2]} submitted onChange={() => {}} />)
    expect(screen.getByRole('combobox', { name: /Hueco 1.*\(bien\)/ })).toBeTruthy()
    expect(screen.getByRole('combobox', { name: /Hueco 2.*\(incorrecto\)/ })).toBeTruthy()
    unmount()
    render(<GapsInput question={{ ...base, type: 'ddwtos' }} elegidas={[0, 2]} submitted onChange={() => {}} />)
    expect(screen.getByRole('button', { name: /Hueco 1.*\(bien\)/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Hueco 2.*\(incorrecto\)/ })).toBeTruthy()
  })

  it('antes de enviar, ningún nombre trae una corrección', () => {
    const base: Omit<GapsQuestion, 'type'> = { id: 'q', topic: 't', topicName: 't', question: 'Completá', text: 'Si sube el [[1]].', choices: ['precio', 'oferta'], explanation: '' }
    render(<GapsInput question={{ ...base, type: 'gapselect' }} elegidas={[0]} submitted={false} onChange={() => {}} />)
    expect(screen.getByRole('combobox', { name: 'Hueco 1' })).toBeTruthy()
  })
})
