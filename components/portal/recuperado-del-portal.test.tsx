// @vitest-environment jsdom
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import { EVENTO_RECUPERADO, MARCA_DE_RECUPERADO, RecuperadoDelPortal, valorDeLaMarca } from './recuperado-del-portal'

beforeEach(() => window.sessionStorage.clear())
afterEach(cleanup)

describe('RecuperadoDelPortal (CX6 · P1-1)', () => {
  it('con la marca: muestra el título y el detalle dentro de role=status, y la borra', async () => {
    window.sessionStorage.setItem(MARCA_DE_RECUPERADO, valorDeLaMarca('inst'))
    render(
      <StrictMode>
        <RecuperadoDelPortal slug="inst" />
      </StrictMode>,
    )
    expect(await screen.findByText('Progreso recuperado')).toBeTruthy()
    expect(screen.getByText('Lo que practicaste como invitado quedó en tu cuenta.')).toBeTruthy()
    expect(screen.getByRole('status').textContent).toContain('Progreso recuperado')
    expect(window.sessionStorage.getItem(MARCA_DE_RECUPERADO)).toBeNull()
  })

  it('sin la marca: la región queda vacía', () => {
    const { container } = render(<RecuperadoDelPortal slug="inst" />)
    expect(container.textContent).toBe('')
    expect(screen.getByRole('status')).toBeTruthy()
  })

  it('se lee una sola vez: un segundo montaje no la vuelve a mostrar', async () => {
    window.sessionStorage.setItem(MARCA_DE_RECUPERADO, valorDeLaMarca('inst'))
    const a = render(<RecuperadoDelPortal slug="inst" />)
    await screen.findByText('Progreso recuperado')
    a.unmount()
    const b = render(<RecuperadoDelPortal slug="inst" />)
    expect(b.container.textContent).toBe('')
  })

  it('se monta primero y la marca llega después, por el evento', async () => {
    const { container } = render(<RecuperadoDelPortal slug="inst" />)
    expect(container.textContent).toBe('')
    act(() => {
      window.sessionStorage.setItem(MARCA_DE_RECUPERADO, valorDeLaMarca('inst'))
      window.dispatchEvent(new Event(EVENTO_RECUPERADO))
    })
    expect(await screen.findByText('Progreso recuperado')).toBeTruthy()
    // Por el evento no se borra: el refresco que sigue remonta la portada y ese montaje la muestra y la consume.
    expect(window.sessionStorage.getItem(MARCA_DE_RECUPERADO)).not.toBeNull()
    const b = render(<RecuperadoDelPortal slug="inst" />)
    expect(await within(b.container).findByText('Progreso recuperado')).toBeTruthy()
    expect(window.sessionStorage.getItem(MARCA_DE_RECUPERADO)).toBeNull()
  })

  it('una marca vieja (de otra visita) no se muestra y se borra', () => {
    window.sessionStorage.setItem(MARCA_DE_RECUPERADO, valorDeLaMarca('inst', Date.now() - 60_000))
    const { container } = render(<RecuperadoDelPortal slug="inst" />)
    expect(container.textContent).toBe('')
    expect(window.sessionStorage.getItem(MARCA_DE_RECUPERADO)).toBeNull()
  })

  it('la marca de otro slug no se muestra y se borra igual', () => {
    window.sessionStorage.setItem(MARCA_DE_RECUPERADO, valorDeLaMarca('otro'))
    const { container } = render(<RecuperadoDelPortal slug="inst" />)
    expect(container.textContent).toBe('')
    expect(window.sessionStorage.getItem(MARCA_DE_RECUPERADO)).toBeNull()
  })
})
