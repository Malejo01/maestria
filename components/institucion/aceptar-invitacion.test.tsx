// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { AceptarInvitacion } from './aceptar-invitacion'
import { INSTITUCION as T } from '@/lib/textos'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('LS118c · AceptarInvitacion', () => {
  it('el «listo» entra a una región viva que ya estaba montada', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ institucion: 'Escuela Norte' })))
    const { container } = render(<AceptarInvitacion token="t" />)
    const region = container.querySelector('[aria-live="polite"]') as HTMLElement
    expect(region.textContent).toBe('')
    // LS118c2 · Vacía, la región no ocupa lugar (sale del flujo) y no es el último hijo: en un `space-y` sumaría su margen.
    expect(region.className).toContain('empty:sr-only')
    expect(region.nextElementSibling).not.toBeNull()
    expect(screen.queryByText(T.unirse.listo('Escuela Norte'))).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: T.unirse.boton }))
    await waitFor(() => expect(region.textContent).toContain(T.unirse.listo('Escuela Norte')))
    expect(container.querySelector('[aria-live="polite"]')).toBe(region)
  })

  it('los errores siguen siendo alertas, afuera de la región cortés', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 410 })))
    const { container } = render(<AceptarInvitacion token="t" />)
    fireEvent.click(screen.getByRole('button', { name: T.unirse.boton }))
    const alerta = await screen.findByRole('alert')
    expect(alerta.textContent).toBe(T.unirse.invalida.detalle)
    expect(container.querySelector('[aria-live="polite"]')?.contains(alerta)).toBe(false)
  })
})
