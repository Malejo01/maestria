// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/react'
import { TipsChest } from './tips-chest'
import type { StudentTip } from '@/lib/types'

afterEach(cleanup)

describe('LS32 · el tip se ve formateado, sin asteriscos', () => {
  it('la **negrita** es <strong> y la fórmula la dibuja KaTeX', async () => {
    const tip = { id: 1, subject: 'Matemática', topicId: 'p', topicName: 'Potencias', misconceptionType: 'Error de signo', tip: '**¿La acción ya pasó?** Probá con $x^2$.' } as StudentTip
    const { container } = render(<TipsChest tips={[tip]} />)
    expect(container.querySelector('strong')?.textContent).toBe('¿La acción ya pasó?')
    expect(container.textContent).not.toContain('**')
    await waitFor(() => expect(container.querySelector('.katex')).not.toBeNull())
  })

  it('LS32b · una fórmula dentro de la negrita: <strong> con la fórmula adentro y sin asteriscos', async () => {
    const tip = { id: 2, subject: 'Matemática', topicId: 'p', topicName: 'Potencias', misconceptionType: 'Error de signo', tip: 'Recordá: **vale $x^2$** siempre.' } as StudentTip
    const { container } = render(<TipsChest tips={[tip]} />)
    await waitFor(() => expect(container.querySelector('strong .katex')).not.toBeNull())
    expect(container.querySelector('strong')?.textContent).toContain('vale')
    expect(container.textContent).not.toContain('**')
  })
})

describe('LS89 · «Todavía no tenés tips»', () => {
  it('es un h2: en /history va bajo el h1 de la página, sin saltear un nivel (heading-order)', () => {
    const { container } = render(<TipsChest tips={[]} />)
    expect(container.querySelector('h3')).toBeNull()
    expect(container.querySelector('h2')?.textContent).toBe('Todavía no tenés tips')
  })
})
