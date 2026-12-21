// @vitest-environment jsdom
/**
 * CS5 · El buscador del docente y las campanitas se bajan a pedido: cada contexto baja solo lo suyo,
 * y mientras llega cada pieza se reserva el mismo lugar (CLS 0). El atajo «/» anda desde el primer momento.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useEffect, useState, type ComponentType } from 'react'
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { Caparazon } from './caparazon'
import { RESERVA_DE_LA_BARRA } from './reservas-de-la-barra'

const ruta = vi.hoisted(() => ({ pathname: '/teacher' }))
const cargadas = vi.hoisted(() => ({ nombres: [] as string[], suelta: null as null | (() => void) }))
vi.mock('next/navigation', () => ({
  usePathname: () => ruta.pathname,
  useSearchParams: () => new URLSearchParams(''),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))
vi.mock('next-auth/react', () => ({ signIn: vi.fn(), signOut: vi.fn(), useSession: () => ({ data: null, status: 'unauthenticated' }) }))
// next/dynamic con cuenta: pide la pieza recién al dibujarse (como el real) y anota cuál bajó.
vi.mock('next/dynamic', () => ({
  default: (cargador: () => Promise<ComponentType<object>>, opciones: { loading: () => React.ReactNode }) =>
    function Diferido() {
      const [Pieza, setPieza] = useState<ComponentType<object> | null>(null)
      useEffect(() => {
        let vigente = true
        void cargador().then((P) => {
          cargadas.nombres.push(P.name)
          if (vigente) setPieza(() => P)
        })
        return () => {
          vigente = false
        }
      }, [])
      return Pieza ? <Pieza /> : opciones.loading()
    },
}))

const docente = { nombre: 'Mónica', email: null, rol: 'DOCENTE' as const, esInvitado: false, esAdmin: false, modalidad: 'particular' as const }
const alumno = { nombre: 'Ana', email: null, rol: 'ALUMNO' as const, esInvitado: false, esAdmin: false }

beforeEach(() => {
  cargadas.nombres = []
  vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Caparazon · piezas diferidas (CS5)', () => {
  it('la alumna no baja el buscador ni la campanita del docente; baja la suya', async () => {
    ruta.pathname = '/aulas'
    render(<Caparazon quien={alumno}><p>x</p></Caparazon>)
    await waitFor(() => expect(cargadas.nombres).toContain('CampanitaAlumno'))
    expect(cargadas.nombres).not.toContain('BuscadorEnLaBarra')
    expect(cargadas.nombres).not.toContain('LupaDelBuscador')
    expect(cargadas.nombres).not.toContain('CampanitaDocente')
  })

  it('la docente baja el buscador, la lupa y su campanita, no la de la alumna', async () => {
    ruta.pathname = '/teacher'
    render(<Caparazon quien={docente}><p>x</p></Caparazon>)
    await waitFor(() => expect(cargadas.nombres).toEqual(expect.arrayContaining(['BuscadorEnLaBarra', 'LupaDelBuscador', 'CampanitaDocente'])))
    expect(cargadas.nombres).not.toContain('CampanitaAlumno')
  })

  it('el visitante no baja ninguna', async () => {
    ruta.pathname = '/'
    render(<Caparazon quien={null}><p>x</p></Caparazon>)
    await act(async () => {})
    expect(cargadas.nombres).toEqual([])
  })

  it('mientras llegan, cada pieza reserva las mismas clases que la definitiva', () => {
    ruta.pathname = '/teacher'
    render(<Caparazon quien={docente}><p>x</p></Caparazon>)
    expect(document.querySelector('[data-buscador-reserva]')!.className).toBe(RESERVA_DE_LA_BARRA.buscador)
    expect(document.querySelector('[data-buscador-reserva] > div')!.className).toBe(RESERVA_DE_LA_BARRA.altoDelCampo)
    expect(document.querySelector('[data-lupa-reserva]')!.className).toContain(RESERVA_DE_LA_BARRA.lupa)
    expect(document.querySelector('[data-campanita-reserva]')!.className).toContain(RESERVA_DE_LA_BARRA.campanita)
  })

  it('ya llegadas, el buscador y la campanita usan la reserva como parte de sus clases', async () => {
    ruta.pathname = '/teacher'
    render(<Caparazon quien={docente}><p>x</p></Caparazon>)
    await waitFor(() => expect(document.querySelector('[data-buscador-barra]')).toBeTruthy())
    expect(document.querySelector('[data-buscador-barra]')!.className).toBe(RESERVA_DE_LA_BARRA.buscador)
    await waitFor(() => expect(document.querySelector('header button[aria-label]:not([data-lupa-del-buscador])')).toBeTruthy())
  })

  it('el atajo «/» anda aunque el buscador todavía no haya llegado: enfoca el campo cuando aparece', async () => {
    ruta.pathname = '/teacher'
    render(<Caparazon quien={docente}><p>x</p></Caparazon>)
    expect(document.querySelector('[data-buscador-reserva]')).toBeTruthy() // todavía la reserva
    const evento = new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true })
    document.body.dispatchEvent(evento)
    expect(evento.defaultPrevented).toBe(true)
    await waitFor(() => expect(document.querySelector('[data-buscador-barra] input')).toBeTruthy())
    // jsdom no calcula offsetParent: el campo se considera oculto y el atajo abre la pantalla completa.
    await waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeTruthy())
  })

  it('«/» escribiendo en un campo no hace nada, y el de la alumna tampoco', () => {
    ruta.pathname = '/aulas'
    render(<Caparazon quien={alumno}><input data-t /></Caparazon>)
    const evento = new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true })
    document.body.dispatchEvent(evento)
    expect(evento.defaultPrevented).toBe(false)
    ruta.pathname = '/teacher'
    cleanup()
    render(<Caparazon quien={docente}><input data-t /></Caparazon>)
    const campo = document.querySelector('[data-t]')!
    fireEvent.keyDown(campo, { key: '/' })
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })
})
