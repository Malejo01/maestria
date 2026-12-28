// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { AvisoSesionVencida } from './aviso-sesion-vencida'
import { SESION_VENCIDA } from '@/lib/textos'
import { avisarSesionVencida, destinoParaVolverAEntrar } from '@/lib/sesion-vencida'

afterEach(cleanup)

describe('AvisoSesionVencida (BJ5)', () => {
  it('no se ve hasta que una API avisa que la sesión venció', () => {
    render(<AvisoSesionVencida esInvitado={false} />)
    expect(screen.queryByText('Tu sesión venció')).toBeNull()
    act(() => avisarSesionVencida())
    expect(screen.getByText('Tu sesión venció')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Volver a entrar' })).toBeTruthy()
    // Revisor de BJ5: es una interrupción, se anuncia como alerta.
    expect(screen.getByRole('alert')).toBeTruthy()
  })

  it('BJ9: la franja queda pegada bajo la barra para verse aunque la persona esté abajo', () => {
    render(<AvisoSesionVencida esInvitado={false} />)
    act(() => avisarSesionVencida())
    const franja = screen.getByRole('alert')
    expect(franja.className).toContain('sticky')
    expect(franja.className).toContain('top-[var(--alto-barra,60px)]')
  })

  it('EQD4.4 · al invitado le dice su link personal, sin botón que lo haga entrar como otra persona', () => {
    render(<AvisoSesionVencida esInvitado />)
    act(() => avisarSesionVencida())
    expect(screen.getByText(SESION_VENCIDA.detalleInvitado)).toBeTruthy()
    expect(screen.queryByRole('button', { name: SESION_VENCIDA.accion })).toBeNull()
  })

  it('EQD4.4 · al alumno con cuenta le dice que lo respondido queda', () => {
    render(<AvisoSesionVencida esInvitado={false} esAlumno />)
    act(() => avisarSesionVencida())
    expect(screen.getByText(SESION_VENCIDA.detalleAlumno)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Volver a entrar' })).toBeTruthy()
  })

  it('el botón va al ingreso con la ruta actual (cuenta)', () => {
    const asignar = vi.fn()
    vi.stubGlobal('location', { pathname: '/autodidacta/3', search: '?x=1', assign: asignar })
    render(<AvisoSesionVencida esInvitado={false} />)
    act(() => avisarSesionVencida())
    fireEvent.click(screen.getByRole('button', { name: 'Volver a entrar' }))
    expect(asignar).toHaveBeenCalledWith('/sign-in?callbackUrl=%2Fautodidacta%2F3%3Fx%3D1')
    vi.unstubAllGlobals()
  })

  it('destinoParaVolverAEntrar', () => {
    expect(destinoParaVolverAEntrar('/aulas')).toBe('/sign-in?callbackUrl=%2Faulas')
  })
})

describe('EQD6.2 · la franja no se pega al título de la página', () => {
  it('deja aire debajo solo mientras está a la vista', () => {
    render(<AvisoSesionVencida esInvitado={false} />)
    expect(document.querySelector('[data-separa-aviso]')).toBeNull()
    act(() => avisarSesionVencida())
    expect(screen.getByRole('alert').nextElementSibling?.hasAttribute('data-separa-aviso')).toBe(true)
  })
})
