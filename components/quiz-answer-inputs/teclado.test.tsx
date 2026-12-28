// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { GapsInput } from './gaps-input'
import { MatchingInput } from './matching-input'
import { OrderingInput } from './ordering-input'
import type { GapsQuestion, MatchingQuestion, OrderingQuestion } from '@/lib/types'

vi.mock('@/components/latex-renderer', () => ({ LaTeXRenderer: ({ content }: { content: string }) => <span>{content}</span> }))

afterEach(cleanup)

/**
 * LS355 · Ningún tipo de pregunta exige arrastrar con el mouse: ordenar y completar «arrastrando» se operan con botones (Tab, Enter o
 * Espacio), y emparejar con listas nativas. Lo que faltaba era lo que un lector de pantalla necesita para no perderse: anunciar qué pasó,
 * conservar el foco al mover y poder soltar con Escape.
 */
describe('ordenar · teclado', () => {
  const q: OrderingQuestion = { id: 'q', type: 'ordering', topic: 't', topicName: 't', question: 'Ordená', items: ['Paleolítico', 'Neolítico', 'Edad de los metales'], explanation: '' }
  function Con() {
    const [orden, setOrden] = useState([0, 1, 2])
    return <OrderingInput question={q} orden={orden} submitted={false} onChange={setOrden} />
  }

  it('Enter en «Bajar» mueve el elemento, anuncia su lugar nuevo y el foco queda en el mismo elemento', async () => {
    const u = userEvent.setup()
    render(<Con />)
    screen.getByRole('button', { name: 'Bajar: Paleolítico' }).focus()
    await u.keyboard('{Enter}')
    expect(screen.getByRole('status').textContent).toBe('Paleolítico: lugar 2 de 3')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Bajar: Paleolítico' }))
    await u.keyboard(' ')
    expect(screen.getByRole('status').textContent).toBe('Paleolítico: lugar 3 de 3')
  })

  it('al llegar al borde, «Bajar» se deshabilita y el foco pasa a «Subir» del mismo elemento (no se pierde)', async () => {
    const u = userEvent.setup()
    render(<Con />)
    screen.getByRole('button', { name: 'Bajar: Paleolítico' }).focus()
    await u.keyboard('{Enter}{Enter}')
    expect((screen.getByRole('button', { name: 'Bajar: Paleolítico' }) as HTMLButtonElement).disabled).toBe(true)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Subir: Paleolítico' }))
  })

  it('los botones miden 44 px (size-11)', () => {
    render(<Con />)
    for (const b of screen.getAllByRole('button')) expect(b.className).toContain('size-11')
  })
})

describe('completar «arrastrando» · teclado', () => {
  const q: GapsQuestion = { id: 'q', type: 'ddwtos', topic: 't', topicName: 't', question: 'Completá', text: 'Si sube el [[1]], baja la [[2]].', choices: ['precio', 'cantidad', 'oferta'], explanation: '' }
  function Con() {
    const [e, setE] = useState<(number | null)[]>([null, null])
    return <GapsInput question={q} elegidas={e} submitted={false} onChange={setE} />
  }
  const palabra = (t: string) => screen.getByText(t, { selector: 'button' })

  it('Enter toma la palabra, anuncia qué hacer; Enter en un hueco la pone y lo anuncia', async () => {
    const u = userEvent.setup()
    render(<Con />)
    palabra('precio').focus()
    await u.keyboard('{Enter}')
    expect(screen.getByRole('status').textContent).toBe('Tomaste «precio». Elegí un hueco, o elegila de nuevo para soltarla.')
    screen.getByRole('button', { name: /Hueco 1/ }).focus()
    await u.keyboard('{Enter}')
    expect(screen.getByRole('status').textContent).toBe('Pusiste «precio» en el hueco 1.')
  })

  it('Escape suelta la palabra que se tomó', async () => {
    const u = userEvent.setup()
    render(<Con />)
    palabra('cantidad').focus()
    await u.keyboard('{Enter}')
    expect(palabra('cantidad').getAttribute('aria-pressed')).toBe('true')
    await u.keyboard('{Escape}')
    expect(palabra('cantidad').getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByRole('status').textContent).toBe('Soltaste «cantidad».')
  })

  it('tocar un hueco ocupado saca la palabra y lo anuncia', async () => {
    const u = userEvent.setup()
    render(<Con />)
    palabra('precio').focus()
    await u.keyboard('{Enter}')
    screen.getByRole('button', { name: /Hueco 1/ }).focus()
    await u.keyboard('{Enter}')
    await u.keyboard('{Enter}')
    expect(screen.getByRole('status').textContent).toBe('Sacaste «precio» del hueco 1.')
  })

  it('palabras y huecos miden 44 px (min-h-11)', () => {
    render(<Con />)
    for (const b of screen.getAllByRole('button')) expect(b.className).toContain('min-h-11')
  })
})

describe('emparejar · teclado', () => {
  const q: MatchingQuestion = { id: 'q', type: 'matching', topic: 't', topicName: 't', question: 'Uní', pairs: [{ left: 'Geertz', right: 'Descripción densa' }, { left: 'Malinowski', right: 'Observación participante' }], distractors: [], explanation: '' }

  it('cada elemento es una lista nativa, alcanzable con Tab y de 44 px; elegir con el teclado cambia la pareja', async () => {
    const u = userEvent.setup()
    const onChange = vi.fn()
    render(<MatchingInput question={q} selected={[null, null]} submitted={false} onChange={onChange} />)
    const lista = screen.getByRole('combobox', { name: 'Pareja de: Geertz' })
    expect(lista.className).toContain('h-11')
    await u.tab()
    expect(document.activeElement).toBe(lista)
    await u.selectOptions(lista, 'Descripción densa')
    expect(onChange).toHaveBeenLastCalledWith(['Descripción densa', null])
  })
})
