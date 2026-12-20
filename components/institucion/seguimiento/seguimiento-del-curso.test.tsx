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
  temas: [
    { tema: 'Límites', nivel: 'bien' as const, unidad: 'Unidad 1: Funciones', unidadOrden: 1 },
    { tema: 'Derivadas', nivel: 'flojo' as const, unidad: 'Unidad 2: Derivadas', unidadOrden: 2 },
  ],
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
    rerender(<SeguimientoDelCurso vista={vista({ temasParaReforzar: [{ tema: 'Límites', unidad: 'Unidad 1: Funciones', unidadOrden: 1 }] })} />)
    expect(screen.getByText('Temas para reforzar en el curso')).toBeTruthy()
    const seccion = screen.getByText('Temas para reforzar en el curso').closest('section') as HTMLElement
    expect(within(seccion).getByText('Límites')).toBeTruthy()
    expect(within(seccion).getByText('Unidad 1: Funciones')).toBeTruthy()
  })

  it('CG4: «Ver temas» agrupa por unidad, en orden, con su resumen, y abre solas las que tienen flojos', () => {
    const temas = [
      { tema: 'Dominio', nivel: 'bien' as const, unidad: 'Unidad 1: Funciones', unidadOrden: 1 },
      { tema: 'Lineales', nivel: 'regular' as const, unidad: 'Unidad 2: Ecuaciones', unidadOrden: 2 },
      { tema: 'Cuadráticas', nivel: 'flojo' as const, unidad: 'Unidad 2: Ecuaciones', unidadOrden: 2 },
    ]
    const { container } = render(<SeguimientoDelCurso vista={vista({ alumnos: [alumno(1, 'Ana', { temas })] })} />)
    const grupos = [...container.querySelectorAll('[data-unidad]')] as HTMLDetailsElement[]
    expect(grupos.map((g) => g.getAttribute('data-unidad'))).toEqual(['1', '2'])
    expect(grupos[0].textContent).toContain('Unidad 1: Funciones')
    expect(grupos[0].textContent).toContain('1 bien')
    expect(grupos[1].textContent).toContain('1 flojo · 1 regular')
    expect(grupos[0].open).toBe(false)
    expect(grupos[1].open).toBe(true)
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

  it('P2-4: con 0 prácticas, en lugar de los chips y «Ver temas» dice «Todavía no practicó»', () => {
    const { container } = render(<SeguimientoDelCurso vista={vista({ alumnos: [alumno(1, 'Ana', { practicas: 0, bien: 0, flojos: 0, temas: [] }), alumno(2, 'Beto')] })} />)
    const ana = container.querySelector('[data-alumno="1"]') as HTMLElement
    expect(ana.textContent).toContain('Todavía no practicó')
    expect(within(ana).queryByText('Ver temas')).toBeNull()
    expect(within(ana).queryByText('0 bien')).toBeNull()
    expect(within(container.querySelector('[data-alumno="2"]') as HTMLElement).getByText('Ver temas')).toBeTruthy()
  })

  it('P2-2: el link nuevo de «Quitar y armar un link nuevo» lleva «Copiar link» y «Quitaste a…» va con borde de acento', async () => {
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } })
    pedirJson.mockResolvedValueOnce({ data: { token: 'T'.repeat(43), slug: 'demo', venceEl: '2027-01-19T12:00:00.000Z' } }).mockResolvedValueOnce({ data: { ok: true } })
    const { container } = render(<SeguimientoDelCurso vista={vista()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Quitar a Ana' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Quitar y armar un link nuevo' }))
    const campo = (await screen.findByLabelText('Link del curso')) as HTMLInputElement
    await userEvent.click(screen.getByRole('button', { name: 'Copiar link' }))
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(campo.value)
    expect(await screen.findByRole('button', { name: 'Link copiado' })).toBeTruthy()
    const estado = screen.getByText('Quitaste a Ana del curso.')
    expect(estado.className).toContain('border-l-2')
    expect(estado.className).toContain('border-accion')
    expect(estado.className).toContain('pl-3')
    expect(container.querySelector('[data-link-nuevo]')).toBeTruthy()
  })

  describe('P1-2: en el celular, una tarjeta por alumno', () => {
    afterEach(() => vi.unstubAllGlobals())
    const celular = () => vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} }))

    it('nombre, «N prácticas · tramo», chips, y «Ver temas» y «Quitar» en la misma línea; sin tabla', async () => {
      celular()
      const { container } = render(<SeguimientoDelCurso vista={vista()} />)
      expect(screen.queryByRole('table')).toBeNull()
      const tarjeta = container.querySelector('[data-alumno="2"]') as HTMLElement
      expect(tarjeta.textContent).toContain('Beto')
      expect(tarjeta.textContent).toContain('3 prácticas · Más de 2 semanas')
      expect(tarjeta.textContent).toContain('1 bien')
      expect(tarjeta.textContent).toContain('1 flojo')
      const ver = within(tarjeta).getByRole('button', { name: 'Ver temas' })
      const quitar = within(tarjeta).getByRole('button', { name: 'Quitar a Beto' })
      expect(ver.parentElement).toBe(quitar.parentElement)
      expect(ver.getAttribute('aria-expanded')).toBe('false')
      await userEvent.click(ver)
      expect(ver.getAttribute('aria-expanded')).toBe('true')
      expect(within(tarjeta).getByText('Derivadas')).toBeTruthy()
    })

    it('con 0 prácticas dice «Todavía no practicó» y deja «Quitar»', () => {
      celular()
      const { container } = render(<SeguimientoDelCurso vista={vista({ alumnos: [alumno(1, 'Ana', { practicas: 0, tramo: 'sin_actividad' as const })] })} />)
      const tarjeta = container.querySelector('[data-alumno="1"]') as HTMLElement
      expect(tarjeta.textContent).toContain('0 prácticas · Sin actividad')
      expect(tarjeta.textContent).toContain('Todavía no practicó')
      expect(within(tarjeta).queryByRole('button', { name: 'Ver temas' })).toBeNull()
      expect(within(tarjeta).getByRole('button', { name: 'Quitar a Ana' })).toBeTruthy()
    })

    it('desde 640 px sigue la tabla accesible', () => {
      vi.stubGlobal('matchMedia', (q: string) => ({ matches: true, media: q, addEventListener: () => {}, removeEventListener: () => {} }))
      render(<SeguimientoDelCurso vista={vista()} />)
      expect(screen.getByRole('table')).toBeTruthy()
    })
  })

  it('sin nadie que comparta, lo dice sin sugerir cuántos hay', () => {
    const { container } = render(<SeguimientoDelCurso vista={vista({ comparten: 0, alumnos: [] })} />)
    expect(screen.getByText('Todavía nadie comparte su avance con vos en este curso.')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
    expect(container.textContent).toContain('0 comparten')
  })
})
