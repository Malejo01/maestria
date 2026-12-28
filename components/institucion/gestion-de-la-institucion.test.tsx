// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

import { GestionDeLaInstitucion } from './gestion-de-la-institucion'
import { INSTITUCION } from '@/lib/textos'

const g = INSTITUCION.gestion
const docentes = [{ userId: 'd2', nombre: 'Ana', esCoordinacion: false }]
const titulo = () => screen.getByRole('heading', { name: g.docentes.titulo })
const abrir = async () => {
  const boton = screen.getByRole('button', { name: g.docentes.quitarA('Ana') })
  await userEvent.click(boton)
  await screen.findByRole('alertdialog')
  return boton
}

beforeEach(() => refresh.mockReset())
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('GestionDeLaInstitucion · L28-c (C453) el foco de «Quitar»', () => {
  it.each(['cancelar', 'Escape'])('al salir con %s vuelve al botón', async (como) => {
    render(<GestionDeLaInstitucion invitaciones={[]} docentes={docentes} />)
    const boton = await abrir()
    if (como === 'Escape') await userEvent.keyboard('{Escape}')
    else await userEvent.click(screen.getByRole('button', { name: g.confirmar.cancelar }))
    await waitFor(() => expect(document.activeElement).toBe(boton))
  })

  it('si de verdad se quitó, va al título de la sección', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
    render(<GestionDeLaInstitucion invitaciones={[]} docentes={docentes} />)
    await abrir()
    await userEvent.click(screen.getByRole('button', { name: g.confirmar.confirmar }))
    await waitFor(() => expect(document.activeElement).toBe(titulo()))
  })

  it('si falló y después cancela, vuelve al botón', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 })))
    render(<GestionDeLaInstitucion invitaciones={[]} docentes={docentes} />)
    const boton = await abrir()
    await userEvent.click(screen.getByRole('button', { name: g.confirmar.confirmar }))
    await screen.findByRole('alert')
    await userEvent.click(screen.getByRole('button', { name: g.confirmar.cancelar }))
    await waitFor(() => expect(document.activeElement).toBe(boton))
  })
})

describe('GestionDeLaInstitucion · L29 (C454) el foco de «Revocar»', () => {
  const invitaciones = [{ id: 7, creada: '1 de diciembre', vence: '8 de diciembre', vencida: false }]
  const d = g.pendientes.revocarDialogo
  const abrirRevocar = async () => {
    render(<GestionDeLaInstitucion invitaciones={invitaciones} docentes={docentes} />)
    const boton = screen.getByRole('button', { name: g.pendientes.revocar })
    await userEvent.click(boton)
    await screen.findByRole('alertdialog')
    return boton
  }

  it.each(['cancelar', 'Escape'])('al salir con %s vuelve al botón', async (como) => {
    const boton = await abrirRevocar()
    if (como === 'Escape') await userEvent.keyboard('{Escape}')
    else await userEvent.click(screen.getByRole('button', { name: d.no }))
    await waitFor(() => expect(document.activeElement).toBe(boton))
  })

  it('si falla, el diálogo se cierra y el foco vuelve al botón', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 })))
    const boton = await abrirRevocar()
    await userEvent.click(screen.getByRole('button', { name: d.si }))
    await screen.findByRole('alert')
    await waitFor(() => expect(document.activeElement).toBe(boton))
  })

  const pendientes = () => screen.getByRole('heading', { name: g.pendientes.titulo })

  it.each([200, 404])('L37 (C514) · si ya no está (%i), el foco va a «Invitaciones sin usar»', async (status) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status })))
    await abrirRevocar()
    await userEvent.click(screen.getByRole('button', { name: d.si }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(pendientes()))
  })

  it('L37 (C514) · al revocar, «Listo, revocaste la invitación» se ve (no solo para lectores)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
    await abrirRevocar()
    await userEvent.click(screen.getByRole('button', { name: d.si }))
    await waitFor(() => expect(screen.getAllByText(d.listo).filter((e) => !e.classList.contains('sr-only'))).toHaveLength(1))
    expect(screen.getByRole('status').textContent).toBe(d.listo)
  })
})

describe('GestionDeLaInstitucion · L37-a (C508) quitar dice lo que pasa', () => {
  it('la lista dice que los cursos del instituto se cierran', () => {
    render(<GestionDeLaInstitucion invitaciones={[]} docentes={docentes} />)
    expect(screen.getByText('Si quitás a un docente, sus grupos siguen siendo suyos; sus cursos del instituto se cierran.')).toBeTruthy()
  })

  it('el diálogo dice que los cursos con link se cierran para siempre', async () => {
    render(<GestionDeLaInstitucion invitaciones={[]} docentes={docentes} />)
    await abrir()
    const dialogo = screen.getByRole('alertdialog')
    expect(dialogo.textContent).toContain('Conserva sus grupos y sus alumnos. Sus cursos del instituto (los que tienen link) se cierran para siempre: los alumnos salen del curso, dejan de compartir su avance y el link deja de servir.')
    expect(dialogo.textContent).not.toContain('no se borra nada')
  })
})

describe('GestionDeLaInstitucion · L46 (C580) el aviso al quitar', () => {
  const invitaciones = [{ id: 7, creada: '1 de diciembre', vence: '8 de diciembre', vencida: false }]

  it('borra el aviso anterior y dice a quién se quitó, a la vista y para el lector', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
    render(<GestionDeLaInstitucion invitaciones={invitaciones} docentes={docentes} />)
    await userEvent.click(screen.getByRole('button', { name: g.pendientes.revocar }))
    await userEvent.click(await screen.findByRole('button', { name: g.pendientes.revocarDialogo.si }))
    await screen.findAllByText(g.pendientes.revocarDialogo.listo)
    await abrir()
    await userEvent.click(screen.getByRole('button', { name: g.confirmar.confirmar }))
    await waitFor(() => expect(screen.getAllByText('Listo, quitaste a Ana del instituto.')).toHaveLength(2))
    expect(screen.queryByText(g.pendientes.revocarDialogo.listo)).toBeNull()
  })

  it('si falla, no anuncia nada y el aviso anterior igual se va', async () => {
    const fetch = vi.fn(async () => new Response('{}', { status: 200 }))
    vi.stubGlobal('fetch', fetch)
    render(<GestionDeLaInstitucion invitaciones={invitaciones} docentes={docentes} />)
    await userEvent.click(screen.getByRole('button', { name: g.pendientes.revocar }))
    await userEvent.click(await screen.findByRole('button', { name: g.pendientes.revocarDialogo.si }))
    await screen.findAllByText(g.pendientes.revocarDialogo.listo)
    fetch.mockImplementation(async () => new Response('{}', { status: 500 }))
    await abrir()
    await userEvent.click(screen.getByRole('button', { name: g.confirmar.confirmar }))
    await screen.findByRole('alert')
    expect(screen.queryByText(/quitaste a Ana/)).toBeNull()
    expect(screen.queryByText(g.pendientes.revocarDialogo.listo)).toBeNull()
  })
})

describe('GestionDeLaInstitucion · L46 (C586) la lista vacía', () => {
  it('sin invitaciones no habla del link que no se muestra', () => {
    const { rerender } = render(<GestionDeLaInstitucion invitaciones={[]} docentes={docentes} />)
    expect(screen.queryByText(new RegExp('No se muestra el link'))).toBeNull()
    expect(screen.getByText(g.pendientes.vacio)).toBeTruthy()
    rerender(<GestionDeLaInstitucion invitaciones={[{ id: 7, creada: 'x', vence: 'y', vencida: false }]} docentes={docentes} />)
    expect(screen.getByText(new RegExp('No se muestra el link'))).toBeTruthy()
  })
})
