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
