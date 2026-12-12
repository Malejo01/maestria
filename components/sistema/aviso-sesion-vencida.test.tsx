// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { AvisoSesionVencida } from './aviso-sesion-vencida'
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

  it('el invitado ve su texto: entra con su nombre', () => {
    render(<AvisoSesionVencida esInvitado />)
    act(() => avisarSesionVencida())
    expect(screen.getByText('Volvé a entrar con tu nombre para seguir.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Entrar con mi nombre' })).toBeTruthy()
  })

  it('el botón va al ingreso con la ruta actual (cuenta) o a /aula (invitado)', () => {
    const asignar = vi.fn()
    vi.stubGlobal('location', { pathname: '/autodidacta/3', search: '?x=1', assign: asignar })
    render(<AvisoSesionVencida esInvitado={false} />)
    act(() => avisarSesionVencida())
    fireEvent.click(screen.getByRole('button', { name: 'Volver a entrar' }))
    expect(asignar).toHaveBeenCalledWith('/sign-in?callbackUrl=%2Fautodidacta%2F3%3Fx%3D1')
    vi.unstubAllGlobals()
  })

  it('destinoParaVolverAEntrar', () => {
    expect(destinoParaVolverAEntrar(false, '/aulas')).toBe('/sign-in?callbackUrl=%2Faulas')
  })

  it('LS372 · el invitado vuelve a la página del grupo donde entra con su nombre; sin ella, al ingreso (`/aula` a secas no existe)', () => {
    expect(destinoParaVolverAEntrar(true, '/aula/ABC234')).toBe('/aula/ABC234')
    expect(destinoParaVolverAEntrar(true, '/aula/ABC234?x=1')).toBe('/aula/ABC234')
    expect(destinoParaVolverAEntrar(true, '/aulas')).toBe('/sign-in?callbackUrl=%2Faulas')
  })
})
