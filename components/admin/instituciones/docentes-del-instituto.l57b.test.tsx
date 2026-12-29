// @vitest-environment jsdom
/** L57 (C681): el botón del link de coordinación, su marca en la lista y lo que lee quien lo acepta. Datos ficticios. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock('@/hooks/use-refrescar-sesion', () => ({ useRefrescarSesion: () => async () => {} }))

import { AceptarInvitacion } from '@/components/institucion/aceptar-invitacion'
import { CoordinacionOcupada } from '@/components/institucion/coordinacion-ocupada'
import { GestionDeLaInstitucion } from '@/components/institucion/gestion-de-la-institucion'
import { INSTITUCION as T } from '@/lib/textos'
import { DocentesDelInstituto } from './docentes-del-instituto'

const fila = { id: 1, creada: 'hoy', vence: 'mañana', vencida: false }
const boton = () => screen.queryByRole('button', { name: T.invitar.botonCoordinacion })
const responder = (status: number, cuerpo: object) => {
  const pedido = vi.fn(async () => new Response(JSON.stringify(cuerpo), { status }))
  vi.stubGlobal('fetch', pedido)
  return pedido
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('la ficha del admin', () => {
  it('ofrece el link de coordinación solo cuando se le dice', () => {
    render(<DocentesDelInstituto institucionId={3} invitaciones={[]} docentes={[]} />)
    expect(boton()).toBeNull()
    cleanup()
    render(<DocentesDelInstituto institucionId={3} invitaciones={[]} docentes={[]} puedeInvitarCoordinacion />)
    expect(boton()).toBeTruthy()
  })

  it('pide con el rol, y dice que ese link es de coordinación; el otro botón sigue igual', async () => {
    const pedido = responder(200, { id: 9, token: 'abc', venceEl: '2027-01-05T00:00:00.000Z' })
    render(<DocentesDelInstituto institucionId={3} invitaciones={[]} docentes={[]} puedeInvitarCoordinacion />)
    fireEvent.click(boton()!)
    expect(await screen.findByText(T.invitar.esDeCoordinacion)).toBeTruthy()
    expect(pedido).toHaveBeenLastCalledWith('/api/admin/instituciones/portal/3/invitaciones', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rol: 'coordinacion' }) })
    fireEvent.click(screen.getByRole('button', { name: T.invitar.boton }))
    await waitFor(() => expect(screen.queryByText(T.invitar.esDeCoordinacion)).toBeNull())
    expect(pedido).toHaveBeenLastCalledWith('/api/admin/instituciones/portal/3/invitaciones', { method: 'POST' })
  })

  it('el motivo sale del código, no del texto (una pestaña con textos viejos no dice «hay 20»)', async () => {
    responder(409, { error: 'otro texto del servidor', codigo: 'ya_tiene_coordinacion' })
    render(<DocentesDelInstituto institucionId={3} invitaciones={[]} docentes={[]} puedeInvitarCoordinacion />)
    fireEvent.click(boton()!)
    expect((await screen.findByRole('alert')).textContent).toBe(T.invitar.yaTieneCoordinacion)
  })

  it('si falla el de coordinación, el foco vuelve a su botón', async () => {
    responder(500, {})
    render(<DocentesDelInstituto institucionId={3} invitaciones={[]} docentes={[]} puedeInvitarCoordinacion />)
    fireEvent.click(boton()!)
    await screen.findByRole('alert')
    await waitFor(() => expect(document.activeElement).toBe(boton()))
  })

  it('con «ya tiene», el botón de coordinación se va y el foco queda en el de docente', async () => {
    responder(409, { codigo: 'ya_tiene_coordinacion' })
    render(<DocentesDelInstituto institucionId={3} invitaciones={[]} docentes={[]} puedeInvitarCoordinacion />)
    fireEvent.click(boton()!)
    await screen.findByRole('alert')
    expect(boton()).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: T.invitar.boton })))
  })

  it.each([
    ['admin', <DocentesDelInstituto key="a" institucionId={3} invitaciones={[{ ...fila, coordinacion: true }, { ...fila, id: 2 }]} docentes={[]} />],
    ['coordinación', <GestionDeLaInstitucion key="c" invitaciones={[{ ...fila, coordinacion: true }, { ...fila, id: 2 }]} docentes={[]} />],
  ])('la lista de pendientes (%s) marca cuál es de coordinación', (_quien, pantalla) => {
    render(pantalla)
    expect(screen.getAllByText(T.gestion.pendientes.deCoordinacion)).toHaveLength(1)
    expect(document.querySelector('[data-invitacion="1"]')!.textContent).toContain(T.gestion.pendientes.deCoordinacion)
  })
})

describe('una invitación vencida', () => {
  const filas = [{ ...fila, vencida: true }, { ...fila, id: 2 }]
  it.each([
    ['admin', <DocentesDelInstituto key="a" institucionId={3} invitaciones={filas} docentes={[]} />],
    ['coordinación', <GestionDeLaInstitucion key="c" invitaciones={filas} docentes={[]} />],
  ])('no ofrece «Revocar» (%s); la vigente sí', (_quien, pantalla) => {
    render(pantalla)
    expect(document.querySelector('[data-invitacion="1"] button')).toBeNull()
    expect(document.querySelector('[data-invitacion="2"] button')!.textContent).toBe(T.gestion.pendientes.revocar)
  })
})

describe('el aviso de revocar', () => {
  const casos = [
    ['con alguna vigente', [{ ...fila, vencida: true }, { ...fila, id: 2 }], true],
    ['con todas vencidas', [{ ...fila, vencida: true }], false],
  ] as const
  it.each(casos)('%s', (_caso, filas, seVe) => {
    for (const pantalla of [
      <DocentesDelInstituto key="a" institucionId={3} invitaciones={[...filas]} docentes={[]} />,
      <GestionDeLaInstitucion key="c" invitaciones={[...filas]} docentes={[]} />,
    ]) {
      const { container } = render(pantalla)
      expect(container.textContent!.includes(T.gestion.pendientes.revocarAviso)).toBe(seVe)
      expect(container.textContent).toContain(T.gestion.pendientes.detalle)
      cleanup()
    }
  })
})

describe('abrir un link de coordinación de un instituto que ya tiene una', () => {
  it('dice por qué, sin «Sumarme», con el foco en el mensaje', () => {
    render(<CoordinacionOcupada />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(T.unirse.coordinacion.yaTiene)
    expect(screen.queryByRole('button', { name: T.unirse.boton })).toBeNull()
    expect(document.activeElement?.textContent).toContain(T.unirse.coordinacion.yaTiene)
    expect(document.activeElement).not.toBe(document.body)
  })
})

describe('aceptar un link de coordinación', () => {
  it('dice que es para coordinar y, al sumarse, lleva a la coordinación', async () => {
    responder(200, { institucion: 'Instituto eqa', coordinacion: true })
    render(<AceptarInvitacion token="t" nombre="Instituto eqa" coordinacion />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(T.unirse.coordinacion.titulo('Instituto eqa'))
    // El detalle dice qué ve la coordinación de los alumnos: es texto de privacidad y no se muestra hasta que lo apruebe Mauro.
    expect(screen.queryByText(/totales del instituto|nombres de alumnos/)).toBeNull()
    expect(screen.queryByText(T.unirse.detalle)).toBeNull()
    expect(document.querySelector('header')!.textContent).toBe(T.unirse.coordinacion.titulo('Instituto eqa'))
    fireEvent.click(screen.getByRole('button', { name: T.unirse.boton }))
    expect((await screen.findByRole('heading', { level: 1, name: T.unirse.coordinacion.listo('Instituto eqa') })).textContent).toBeTruthy()
    expect(screen.getByRole('link', { name: T.unirse.coordinacion.ir }).getAttribute('href')).toBe('/teacher/institucion')
  })

  it('si ya hay coordinación, lo dice', async () => {
    responder(409, { error: 'ya_tiene_coordinacion' })
    render(<AceptarInvitacion token="t" nombre="Instituto eqa" coordinacion />)
    fireEvent.click(screen.getByRole('button', { name: T.unirse.boton }))
    expect((await screen.findByRole('alert')).textContent).toBe(T.unirse.coordinacion.yaTiene)
  })
})
