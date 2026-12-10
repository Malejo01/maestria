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
})
