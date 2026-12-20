// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const pedirJson = vi.fn()
vi.mock('@/lib/pedir-json', () => ({ pedirJson: (...a: unknown[]) => pedirJson(...a) }))

import type { VistaDelCurso } from '@/lib/vista-del-curso'
import { SeguimientoDelCurso } from './seguimiento-del-curso'

const alumno = (id: number, nombre: string, sobre = {}) => ({
  materiaId: id,
  nombre,
  practicas: 3,
  tramo: 'esta_semana' as const,
  bien: 1,
  regular: 0,
  flojos: 1,
  temas: [{ tema: 'Límites', nivel: 'bien' as const }, { tema: 'Derivadas', nivel: 'flojo' as const }],
  ...sobre,
})
const vista = (sobre: Partial<VistaDelCurso> = {}): VistaDelCurso => ({ cursoId: 4, curso: 'Análisis I', programa: 'Análisis Matemático', comparten: 2, alumnos: [alumno(1, 'Ana'), alumno(2, 'Beto', { tramo: 'mas_de_2' })], ...sobre })

beforeEach(() => pedirJson.mockReset())
afterEach(cleanup)

describe('SeguimientoDelCurso (BZ3)', () => {
  it('muestra «N comparten» y no habla de quienes entraron o no comparten', () => {
    const { container } = render(<SeguimientoDelCurso vista={vista()} />)
    expect(screen.getByText('2 comparten')).toBeTruthy()
    expect(container.textContent).not.toMatch(/entraron|no comparten|inscript/i)
  })

  it('una tabla accesible con el tramo de actividad (nunca una fecha) y los temas en texto', () => {
    const { container } = render(<SeguimientoDelCurso vista={vista()} />)
    const tabla = screen.getByRole('table')
    expect(within(tabla).getAllByRole('columnheader').map((c) => c.textContent)).toEqual(['Alumno', 'Prácticas', 'Actividad', 'Temas', 'Acciones'])
    const fila = container.querySelector('[data-alumno="2"]') as HTMLElement
    expect(within(fila).getByRole('rowheader').textContent).toBe('Beto')
    expect(fila.textContent).toContain('Más de 2 semanas')
    expect(fila.textContent).toContain('3 prácticas')
    expect(fila.textContent).toContain('1 bien')
    expect(fila.textContent).toContain('1 flojo')
    expect(container.textContent).not.toMatch(/\d{1,2}\/\d{1,2}\/\d{2,4}|\d{4}-\d{2}-\d{2}/)
  })

  it('«Temas para reforzar» aparece solo si la vista la trae', () => {
    const { rerender } = render(<SeguimientoDelCurso vista={vista()} />)
    expect(screen.queryByText('Temas para reforzar en el curso')).toBeNull()
    rerender(<SeguimientoDelCurso vista={vista({ temasParaReforzar: ['Límites'] })} />)
    expect(screen.getByText('Temas para reforzar en el curso')).toBeTruthy()
    const seccion = screen.getByText('Temas para reforzar en el curso').closest('section') as HTMLElement
    expect(within(seccion).getByText('Límites')).toBeTruthy()
  })

  it('dice que no es anónimo', () => {
    render(<SeguimientoDelCurso vista={vista()} />)
    expect(screen.getByText(/Ves el nombre de cada persona/)).toBeTruthy()
  })

  it('cada fila trae «Quitar» y al quitar la fila sale y baja el conteo', async () => {
    pedirJson.mockResolvedValue({ data: { ok: true } })
    render(<SeguimientoDelCurso vista={vista()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Quitar a Ana' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Solo quitar' }))
    expect(pedirJson).toHaveBeenCalledWith('/api/teacher/institucion/cursos/4/alumnos/1', { method: 'DELETE' })
    expect(await screen.findByText('1 comparte')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Quitar a Ana' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Quitar a Beto' })).toBeTruthy()
  })

  it('sin nadie que comparta, lo dice sin sugerir cuántos hay', () => {
    const { container } = render(<SeguimientoDelCurso vista={vista({ comparten: 0, alumnos: [] })} />)
    expect(screen.getByText('Todavía nadie comparte su avance con vos en este curso.')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
    expect(container.textContent).toContain('0 comparten')
  })
})
