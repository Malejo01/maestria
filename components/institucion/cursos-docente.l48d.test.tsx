// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

/** L48-8 (J5) · El diálogo de cerrar un curso del instituto dice qué pasa con el plan. */
const pedirJson = vi.fn()
vi.mock('@/lib/pedir-json', () => ({ pedirJson: (...a: unknown[]) => pedirJson(...a) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

import { CursosDocente } from './cursos-docente'
import { CURSOS_INSTITUTO as T } from '@/lib/textos'

const curso = { id: 4, nombre: 'Curso eqa', programaId: 5, programa: 'Programa eqa', linkVigente: true, venceEl: '2027-03-19T12:00:00.000Z', creadoEl: '2026-12-20T12:00:00.000Z' }
const abrir = async () => {
  render(<CursosDocente cursosIniciales={[curso]} programas={[]} ahoraDelServidor="2026-12-29T15:00:00.000Z" />)
  await userEvent.click(screen.getByRole('button', { name: T.docente.cerrar.boton }))
  return screen.getByRole('alertdialog')
}

beforeEach(() => pedirJson.mockReset())
afterEach(cleanup)

describe('cerrar un curso: el plan', () => {
  it('dice cuántos alumnos pasan a contar, sin link si el plan alcanza', async () => {
    pedirJson.mockResolvedValue({ data: { pasan: 4, total: 7, corto: null, materia: 'M eqa' } })
    const dialogo = await abrir()
    expect(pedirJson.mock.calls[0][0]).toBe('/api/teacher/institucion/cursos/4')
    expect(await screen.findByText(T.docente.cerrar.pasanAlPlan(4, 'M eqa'))).toBeTruthy()
    expect(dialogo.querySelector('a')).toBeNull()
  })
  it('si se pasa del cupo, dice para cuántos alcanza y lleva a los planes', async () => {
    pedirJson.mockResolvedValue({ data: { pasan: 1, total: 6, corto: { tipo: 'cupo', cupo: 5 }, materia: 'M eqa' } })
    await abrir()
    expect(await screen.findByText(T.docente.cerrar.pasanAlPlan(1, 'M eqa'))).toBeTruthy()
    expect(screen.getByText(/Tu plan alcanza para 5 alumnos: con estos serían 6\./)).toBeTruthy()
    expect(screen.getByRole('link', { name: T.docente.cerrar.verPlanes }).getAttribute('href')).toBe('/precios')
  })
  it('en el gratis lo dice con particulares y un curso', async () => {
    pedirJson.mockResolvedValue({ data: { pasan: 4, total: 7, corto: { tipo: 'gratis', particulares: 2, porCurso: 35 } } })
    await abrir()
    expect(await screen.findByText(/Tu plan alcanza para 2 alumnos particulares y un curso de hasta 35/)).toBeTruthy()
  })
  it('sin nadie que pase, o si la lectura falla, el diálogo queda como siempre', async () => {
    pedirJson.mockResolvedValue({ data: { pasan: 0, total: 0, corto: null } })
    const dialogo = await abrir()
    expect(dialogo.textContent).not.toContain('tu plan')
    cleanup()
    pedirJson.mockResolvedValue({ error: 'x' })
    const otro = await abrir()
    expect(otro.textContent).not.toContain('tu plan')
    expect(screen.getByRole('button', { name: T.docente.cerrar.confirmar })).toBeTruthy()
  })
})
