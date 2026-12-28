// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

vi.mock('@/hooks/use-entrar-con-google', () => ({ useEntrarConGoogle: () => ({ abriendo: false, sinRed: false, entrar: vi.fn() }) }))

import { TopeDelBasico } from './tope-del-basico'

afterEach(cleanup)

describe('L34-a · C486: la caja del tope', () => {
  const caja = () => screen.getByRole('region')

  it('en el portal puede recibir el foco y se describe con el motivo', () => {
    render(<TopeDelBasico invitado texto="Usaste las 4." />)
    expect(caja().getAttribute('tabindex')).toBe('-1')
    expect(document.getElementById(caja().getAttribute('aria-describedby') ?? '')?.textContent).toBe('Usaste las 4.')
  })

  it('fuera del portal es la de siempre', () => {
    render(<TopeDelBasico invitado={false} texto="Usaste las 4." />)
    expect(caja().getAttribute('tabindex')).toBeNull()
    expect(caja().getAttribute('aria-describedby')).toBeNull()
  })
})
