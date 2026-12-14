// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import type { FilaDeOpinion } from '@/lib/opiniones'

const { leerOpiniones } = vi.hoisted(() => ({ leerOpiniones: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => ({ email: 'a@x' }) }))
vi.mock('@/lib/opiniones-server', () => ({ leerOpiniones }))
vi.mock('@/lib/progreso-compartido-server', () => ({ decideNombreConsentido: async () => () => false }))
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND') } }))

import OpinionesAdminPage from './page'

afterEach(cleanup)

const fila = (momento: FilaDeOpinion['momento'], puntaje: number, i: number): FilaDeOpinion => ({
  materia: 'Materia Ficticia', momento, puntaje, recomendaria: momento === 'segunda_practica' ? 'si' : null, comentario: null,
  cerrada: false, fecha: '2026-12-10T12:00:00Z', alumno: 'Ficticia', alumnoId: `u${i}`, materiaId: i,
})

describe('/admin/opiniones (BR10)', () => {
  it('cada promedio dice cuántos contestaron y, con menos de 3, no muestra el promedio', async () => {
    leerOpiniones.mockResolvedValue([fila('segunda_practica', 4, 1), fila('segunda_practica', 3, 2), fila('segunda_practica', 3, 3), fila('post_examen', 5, 4)])
    render(await OpinionesAdminPage())
    expect(screen.getAllByText('3,3 · 3 respuestas').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Pocas respuestas (1)').length).toBeGreaterThan(0)
    const preguntas = screen.getByRole('heading', { name: 'Promedio por pregunta' }).closest('section') as HTMLElement
    expect(within(preguntas).queryByText(/5,0/)).toBeNull()
    expect(screen.getByText('En total: 3 respuestas')).toBeTruthy()
  })
  it('debajo de «Exportar CSV» dice que el archivo tampoco lleva el nombre de quien no aceptó', async () => {
    leerOpiniones.mockResolvedValue([fila('segunda_practica', 4, 1)])
    render(await OpinionesAdminPage())
    expect(screen.getByText('El archivo tampoco lleva nombre si la persona no aceptó compartir.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Exportar CSV' })).toBeTruthy()
  })
  it('sin opiniones no hay botón ni aviso del CSV', async () => {
    leerOpiniones.mockResolvedValue([])
    render(await OpinionesAdminPage())
    expect(screen.queryByText(/El archivo tampoco lleva nombre/)).toBeNull()
  })
  it('BR10b: en la tabla por materia, cada promedio respeta el mínimo de 3 de su pregunta (4 respuestas, solo 1 de «¿Te ayudó?»)', async () => {
    leerOpiniones.mockResolvedValue([fila('segunda_practica', 4, 1), fila('segunda_practica', 3, 2), fila('segunda_practica', 3, 3), fila('post_examen', 5, 4)])
    render(await OpinionesAdminPage())
    const tabla = screen.getByRole('table')
    const celdas = within(within(tabla).getByRole('row', { name: /Materia Ficticia/ })).getAllByRole('cell')
    expect(celdas[0].textContent).toBe('3,3 · 3 respuestas')
    expect(celdas[1].textContent).toBe('Pocas respuestas (1)')
    expect(tabla.textContent).not.toMatch(/5,0/)
  })
})
