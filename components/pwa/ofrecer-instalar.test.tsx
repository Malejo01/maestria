// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { OfrecerInstalar } from './ofrecer-instalar'
import { escucharInstalacion } from '@/lib/instalar-cliente'

const TITULO = 'Agregala a tu pantalla de inicio'
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; SM-A105M) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36'
const ESCRITORIO = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36'
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1'

/** AZ3 · «Agregala a tu pantalla de inicio»: una vez, al terminar el primer cuestionario, sólo en el celular. */
describe('OfrecerInstalar', () => {
  beforeAll(() => {
    Object.defineProperty(window, 'matchMedia', { value: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} }), configurable: true })
    escucharInstalacion()
  })
  beforeEach(() => localStorage.clear())
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    // «appinstalled» borra el aviso guardado: ningún test hereda el de otro.
    window.dispatchEvent(new Event('appinstalled'))
  })

  const avisoDelNavegador = () =>
    act(() => {
      window.dispatchEvent(Object.assign(new Event('beforeinstallprompt'), { prompt: async () => {}, userChoice: Promise.resolve({ outcome: 'dismissed' }) }))
    })
  const usuario = (ua: string) => vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ua)

  it('en Android, con el aviso: aparece al terminar el primero y nunca más', () => {
    usuario(ANDROID)
    avisoDelNavegador()
    render(<OfrecerInstalar intento="1" />)
    expect(screen.getByText(TITULO)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Agregar' })).toBeTruthy()
    cleanup()
    render(<OfrecerInstalar intento="2" />)
    expect(screen.queryByText(TITULO)).toBeNull()
  })

  it('en la compu no se ofrece nunca, aunque el navegador lo permita', () => {
    usuario(ESCRITORIO)
    avisoDelNavegador()
    render(<OfrecerInstalar intento="1" />)
    expect(screen.queryByText(TITULO)).toBeNull()
  })

  it('en el iPhone explica los pasos de Safari, sin botón de instalar', () => {
    usuario(IPHONE)
    render(<OfrecerInstalar intento="1" />)
    expect(screen.getByText(TITULO)).toBeTruthy()
    expect(screen.getByText(/Compartir/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Agregar' })).toBeNull()
    expect(screen.getByText(/volver a entrar con el link de tu profe/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Ahora no' })).toBeTruthy()
  })

  it('DB3 · en el iPhone, la invitada del portal no recibe la oferta; con cuenta o en Android sí', () => {
    usuario(IPHONE)
    render(<OfrecerInstalar intento="1" invitadoDelPortal />)
    expect(screen.queryByText(TITULO)).toBeNull()
    expect(document.querySelector('[data-instalar]')).toBeNull()
    cleanup()
    render(<OfrecerInstalar intento="1" />)
    expect(document.querySelector('[data-instalar]')).not.toBeNull()
    cleanup()
    window.dispatchEvent(new Event('appinstalled'))
    localStorage.clear()
    vi.restoreAllMocks()
    usuario(ANDROID)
    avisoDelNavegador()
    render(<OfrecerInstalar intento="3" invitadoDelPortal />)
    expect(document.querySelector('[data-instalar]')).not.toBeNull()
  })

  it('DB3 · si la sesión llega después de montar, la oferta ya mostrada se retira', () => {
    usuario(IPHONE)
    const { rerender } = render(<OfrecerInstalar intento="1" invitadoDelPortal={false} />)
    expect(document.querySelector('[data-instalar]')).not.toBeNull()
    rerender(<OfrecerInstalar intento="1" invitadoDelPortal />)
    expect(document.querySelector('[data-instalar]')).toBeNull()
  })
})
