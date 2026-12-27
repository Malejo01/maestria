// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Portada } from './portada'
import type { PortalDeInstituto } from '@/lib/portal-institucion'
import { PEDIDO_LISTO, PORTAL } from '@/lib/textos'

const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh: vi.fn(), replace: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ signIn: vi.fn(), useSession: () => ({ data: null, status: 'unauthenticated' }) }))

const materia = (n: number) => ({ slug: `materia-${n}`, nombre: `Materia ${n}`, unidades: 5, temas: 32 })
const portal: PortalDeInstituto = {
  id: 1,
  slug: 'instituto-demo',
  nombre: 'Instituto Demo',
  descripcion: '',
  materias: 2,
  carreras: [{ nombre: 'Profesorado', anios: [{ anio: 1, materias: [materia(1), materia(2)] }] }],
}
const invitada = { nombre: 'Ana', esInvitado: true }

const respuesta = (status: number, cuerpo?: unknown) => new Response(cuerpo === undefined ? '' : JSON.stringify(cuerpo), { status })
const conFetch = (f: () => Promise<Response>) => {
  const doble = vi.fn(f)
  vi.stubGlobal('fetch', doble)
  return doble
}
const boton = (n: number) => screen.getByRole('button', { name: new RegExp(`Materia ${n}`) }) as HTMLButtonElement
const tocar = (n: number) => userEvent.click(boton(n))
const montar = (props: Partial<Parameters<typeof Portada>[0]> = {}) => render(<Portada portal={portal} quien={invitada} {...props} />)

beforeEach(() => push.mockClear())
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Portada · L19-a · mientras arma la materia', () => {
  it('la materia tocada dice «Abriendo…» y tiene aria-busy; las demás quedan deshabilitadas y no se vuelve a llamar', async () => {
    const fetch = conFetch(() => new Promise<Response>(() => {}))
    montar()
    await tocar(1)
    expect(boton(1).textContent).toContain(PORTAL.portada.abriendo)
    expect(boton(1).getAttribute('aria-busy')).toBe('true')
    expect(boton(2).disabled).toBe(true)
    expect(boton(2).textContent).not.toContain(PORTAL.portada.abriendo)
    await tocar(1)
    await tocar(2)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('después de un 200 «Abriendo…» se mantiene hasta que cambia la pantalla', async () => {
    const fetch = conFetch(async () => respuesta(200, { id: 77 }))
    montar()
    await tocar(1)
    expect(push).toHaveBeenCalledWith('/autodidacta/77')
    expect(boton(1).textContent).toContain(PORTAL.portada.abriendo)
    await tocar(1)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('al volver con «atrás» (pageshow persistido) se suelta y se puede tocar otra vez', async () => {
    const fetch = conFetch(async () => respuesta(200, { id: 77 }))
    montar()
    await tocar(1)
    act(() => {
      window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }))
    })
    expect(boton(1).textContent).not.toContain(PORTAL.portada.abriendo)
    expect(boton(2).disabled).toBe(false)
    await tocar(2)
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('el botón «Practicar» de una materia pedida también dice «Abriendo…»', async () => {
    conFetch(() => new Promise<Response>(() => {}))
    montar({ pedidas: ['materia-1'] })
    await userEvent.click(screen.getByRole('button', { name: PEDIDO_LISTO.practicarMateria('Materia 1') }))
    const pedida = screen.getByRole('button', { name: `${PORTAL.portada.abriendo} Materia 1` })
    expect(pedida.textContent).toBe(PORTAL.portada.abriendo)
    expect(pedida.getAttribute('aria-busy')).toBe('true')
  })
})

describe('Portada · L19-a · el error sale junto a la materia', () => {
  it('un 500 con { error } sale en el <li> de la materia, el botón lo apunta y «Abriendo…» se suelta', async () => {
    conFetch(async () => respuesta(500, { error: 'Falló en el servidor.' }))
    montar()
    await tocar(1)
    const alerta = await screen.findByRole('alert')
    expect(alerta.textContent).toBe('Falló en el servidor.')
    expect(boton(1).closest('li')!.contains(alerta)).toBe(true)
    expect(boton(1).getAttribute('aria-describedby')).toBe(alerta.id)
    expect(alerta.id).not.toBe('')
    expect(boton(2).getAttribute('aria-describedby')).toBeNull()
    expect(boton(1).textContent).not.toContain(PORTAL.portada.abriendo)
    expect(boton(1).getAttribute('aria-busy')).toBeNull()
    expect(boton(2).disabled).toBe(false)
  })

  it.each([
    ['un 502 sin cuerpo', async () => respuesta(502), PORTAL.errores.noSePudo],
    ['sin red', async () => { throw new TypeError('Failed to fetch') }, PORTAL.errores.sinRed],
  ])('%s', async (_, f, texto) => {
    conFetch(f as () => Promise<Response>)
    montar()
    await tocar(1)
    expect((await screen.findByRole('alert')).textContent).toBe(texto)
  })

  it('en una materia pedida, el error sale en esa fila y una sola vez', async () => {
    conFetch(async () => respuesta(500, { error: 'Falló en el servidor.' }))
    montar({ pedidas: ['materia-1'] })
    const practicar = () => screen.getByRole('button', { name: PEDIDO_LISTO.practicarMateria('Materia 1') })
    await userEvent.click(practicar())
    const alerta = await screen.findByRole('alert')
    expect(practicar().closest('li')!.contains(alerta)).toBe(true)
    expect(practicar().getAttribute('aria-describedby')).toBe(alerta.id)
    expect(screen.getAllByRole('alert')).toHaveLength(1)
  })

  it('el error de «¿No sos vos?» sigue arriba, fuera de las materias', async () => {
    conFetch(async () => respuesta(500))
    montar()
    await userEvent.click(screen.getByRole('button', { name: PORTAL.portada.noSoy }))
    const alerta = await screen.findByRole('alert')
    expect(alerta.textContent).toBe(PORTAL.errores.noPudimosSalir)
    expect(alerta.closest('li')).toBeNull()
    expect(within(screen.getByRole('list')).queryByRole('alert')).toBeNull()
  })
})
