// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { dejarPasar } from '@/tests/lib/turnos'

const pedirJson = vi.fn()
vi.mock('@/lib/pedir-json', () => ({ pedirJson: (...a: unknown[]) => pedirJson(...a) }))

import { QuitarAlumno } from './quitar-alumno'

const TOKEN = 'T'.repeat(43)
beforeEach(() => pedirJson.mockReset())
afterEach(cleanup)

describe('QuitarAlumno (BZ2)', () => {
  it('dice que el alumno puede volver con el mismo link hasta que se renueve, y ofrece «Nuevo link»', async () => {
    render(<QuitarAlumno cursoId={4} materiaId={7} nombre="Ana" alQuitar={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Quitar a Ana' }))
    expect(await screen.findByText('¿Quitar a Ana del curso?')).toBeTruthy()
    expect(screen.getByText(/Con el mismo link puede volver a sumarse; un link nuevo lo evita/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Quitar y armar un link nuevo' })).toBeTruthy()
    expect(pedirJson).not.toHaveBeenCalled()
  })

  it('P2-3: «Quitar y armar un link nuevo» es la principal, «Solo quitar» un secundario neutro (sin rojo) y «Cancelar» el terciario', async () => {
    render(<QuitarAlumno cursoId={4} materiaId={7} nombre="Ana" alQuitar={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Quitar a Ana' }))
    const principal = await screen.findByRole('button', { name: 'Quitar y armar un link nuevo' })
    const solo = screen.getByRole('button', { name: 'Solo quitar' })
    const cancelar = screen.getByRole('button', { name: 'Cancelar' })
    expect(principal.className).toContain('bg-accion')
    expect(solo.className).not.toContain('text-flojo')
    expect(solo.className).not.toContain('bg-accion ')
    expect(cancelar.className).toContain('bg-transparent')
  })

  it('«Solo quitar» borra el vínculo de ese alumno en ese curso', async () => {
    pedirJson.mockResolvedValue({ data: { ok: true } })
    const alQuitar = vi.fn()
    render(<QuitarAlumno cursoId={4} materiaId={7} nombre="Ana" alQuitar={alQuitar} />)
    await userEvent.click(screen.getByRole('button', { name: 'Quitar a Ana' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Solo quitar' }))
    expect(pedirJson).toHaveBeenCalledTimes(1)
    expect(pedirJson.mock.calls[0][0]).toBe('/api/teacher/institucion/cursos/4/alumnos/7')
    expect((pedirJson.mock.calls[0][1] as RequestInit).method).toBe('DELETE')
    expect(alQuitar).toHaveBeenCalledWith(7)
  })

  it('«Quitar y armar un link nuevo» quita y renueva el link; entrega el link nuevo una vez', async () => {
    pedirJson.mockResolvedValueOnce({ data: { token: TOKEN, slug: 'demo', venceEl: '2027-01-19T12:00:00.000Z' } }).mockResolvedValueOnce({ data: { ok: true } })
    const alQuitar = vi.fn()
    const alLinkNuevo = vi.fn()
    render(<QuitarAlumno cursoId={4} materiaId={7} nombre="Ana" alQuitar={alQuitar} alLinkNuevo={alLinkNuevo} />)
    await userEvent.click(screen.getByRole('button', { name: 'Quitar a Ana' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Quitar y armar un link nuevo' }))
    expect(pedirJson).toHaveBeenCalledTimes(2)
    // primero el link nuevo y después quitar
    expect((pedirJson.mock.calls[0][1] as RequestInit).method).toBe('PATCH')
    expect((pedirJson.mock.calls[1][1] as RequestInit).method).toBe('DELETE')
    expect(alLinkNuevo).toHaveBeenCalledWith(expect.objectContaining({ url: `${window.location.origin}/i/demo/c/${TOKEN}` }))
    expect(alQuitar).toHaveBeenCalledWith(7)
  })

  it('si el link nuevo no se puede armar, no se quita a nadie', async () => {
    pedirJson.mockResolvedValue({ error: 'x' })
    const alQuitar = vi.fn()
    render(<QuitarAlumno cursoId={4} materiaId={7} nombre="Ana" alQuitar={alQuitar} />)
    await userEvent.click(screen.getByRole('button', { name: 'Quitar a Ana' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Quitar y armar un link nuevo' }))
    expect(await screen.findByText(/No pudimos armar el link/)).toBeTruthy()
    expect(pedirJson).toHaveBeenCalledTimes(1)
    expect(alQuitar).not.toHaveBeenCalled()
  })

  it('si no se pudo quitar, no avisa que se quitó y muestra el error', async () => {
    pedirJson.mockResolvedValue({ error: 'x' })
    const alQuitar = vi.fn()
    render(<QuitarAlumno cursoId={4} materiaId={7} nombre="Ana" alQuitar={alQuitar} />)
    await userEvent.click(screen.getByRole('button', { name: 'Quitar a Ana' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Solo quitar' }))
    expect(await screen.findByText(/No pudimos quitar al alumno/)).toBeTruthy()
    expect(alQuitar).not.toHaveBeenCalled()
  })
})

describe('QuitarAlumno · L28-c (C453) el foco', () => {
  it.each(['Cancelar', 'Escape'])('al salir con %s vuelve al botón «Quitar»', async (como) => {
    render(<QuitarAlumno cursoId={4} materiaId={7} nombre="Ana" alQuitar={vi.fn()} />)
    const boton = screen.getByRole('button', { name: 'Quitar a Ana' })
    await userEvent.click(boton)
    await screen.findByRole('alertdialog')
    if (como === 'Escape') await userEvent.keyboard('{Escape}')
    else await userEvent.click(screen.getByRole('button', { name: como }))
    await waitFor(() => expect(document.activeElement).toBe(boton))
  })

  it('si de verdad se quitó, no vuelve al botón: el foco lo maneja quien lo usa', async () => {
    pedirJson.mockResolvedValue({ data: { ok: true } })
    render(<QuitarAlumno cursoId={4} materiaId={7} nombre="Ana" alQuitar={vi.fn()} />)
    const boton = screen.getByRole('button', { name: 'Quitar a Ana' })
    await userEvent.click(boton)
    await userEvent.click(await screen.findByRole('button', { name: 'Solo quitar' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    await dejarPasar(20)
    expect(document.activeElement).not.toBe(boton)
  })
})
