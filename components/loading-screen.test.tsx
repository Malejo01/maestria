// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { LoadingScreen } from './loading-screen'
import { TEXTOS_SUELTOS } from '@/lib/textos'

afterEach(cleanup)

describe('DD1 · la espera', () => {
  it('tiene un heading de nivel 1 con «preparando tu cuestionario»', () => {
    render(<LoadingScreen />)
    const h1 = screen.getAllByRole('heading', { level: 1 })
    expect(h1).toHaveLength(1)
    expect(h1[0].textContent).toBe(TEXTOS_SUELTOS.preparandoTuCuestionario)
  })
})
