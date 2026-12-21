// @vitest-environment jsdom
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MARCA_DE_RECUPERADO, RecuperadoDelPortal } from './recuperado-del-portal'

beforeEach(() => window.sessionStorage.clear())
afterEach(cleanup)

describe('RecuperadoDelPortal (CX6 · P1-1)', () => {
  it('con la marca: muestra el título y el detalle dentro de role=status, y la borra', async () => {
    window.sessionStorage.setItem(MARCA_DE_RECUPERADO, '1')
    render(
      <StrictMode>
        <RecuperadoDelPortal />
      </StrictMode>,
    )
    expect(await screen.findByText('Progreso recuperado')).toBeTruthy()
    expect(screen.getByText('Lo que practicaste como invitado quedó en tu cuenta.')).toBeTruthy()
    expect(screen.getByRole('status').textContent).toContain('Progreso recuperado')
    expect(window.sessionStorage.getItem(MARCA_DE_RECUPERADO)).toBeNull()
  })

  it('sin la marca: la región queda vacía', () => {
    const { container } = render(<RecuperadoDelPortal />)
    expect(container.textContent).toBe('')
    expect(screen.getByRole('status')).toBeTruthy()
  })

  it('se lee una sola vez: un segundo montaje no la vuelve a mostrar', async () => {
    window.sessionStorage.setItem(MARCA_DE_RECUPERADO, '1')
    const a = render(<RecuperadoDelPortal />)
    await screen.findByText('Progreso recuperado')
    a.unmount()
    const b = render(<RecuperadoDelPortal />)
    expect(b.container.textContent).toBe('')
  })
})
