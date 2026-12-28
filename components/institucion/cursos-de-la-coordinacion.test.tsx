// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { CursosDeLaCoordinacion } from './cursos-de-la-coordinacion'
import type { CursoVisible } from '@/lib/instituciones'

afterEach(cleanup)

const curso = (id: number, materia: string, alumnos: number | null, docente = 'Ana García'): CursoVisible => ({
  id, curso: `Curso ${id}`, materia, docente, tareas: 1, alumnos, entregas: alumnos,
  conDatosOcultos: alumnos === null, temasFlojos: alumnos === null ? null : { cantidad: 0, nombres: [] },
  enRango: {},
})

function cursos(n: number): CursoVisible[] {
  const lista = Array.from({ length: n }, (_, i) => curso(i + 1, i < 2 ? 'Álgebra I' : `Materia ${i}`, 10))
  lista[n - 1] = curso(n, 'Física', null)
  return lista
}
const totales = { alumnos: 70, entregas: 70 }
const montar = (n: number) => render(<CursosDeLaCoordinacion vista={{ cursos: cursos(n), totales }} conTemasPorCurso />)

describe('CursosDeLaCoordinacion', () => {
  it('con 8 cursos no hay campo; con 9, sí, con etiqueta visible y ayuda unida', () => {
    montar(8)
    expect(screen.queryByRole('searchbox')).toBeNull()
    cleanup()
    montar(9)
    const campo = screen.getByRole('searchbox', { name: 'Buscar un grupo' })
    const ayuda = document.getElementById(campo.getAttribute('aria-describedby')!)
    expect(ayuda?.textContent).toBe('Por grupo, materia o docente.')
    expect(document.querySelector('label')?.textContent).toBe('Buscar un grupo')
  })

  it('escribir filtra las filas, avisa en el status y quita la fila de totales; sin filtro vuelve', () => {
    const { container } = montar(9)
    expect(container.querySelector('tfoot')).not.toBeNull()
    expect(screen.getByRole('status').textContent).toBe('')
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'algebra' } })
    expect(container.querySelectorAll('tbody tr')).toHaveLength(2)
    expect(screen.getByRole('status').textContent).toBe('Mostrando 2 de 9 grupos')
    expect(container.querySelector('tfoot')).toBeNull()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '' } })
    expect(container.querySelectorAll('tbody tr')).toHaveLength(9)
    expect(container.querySelector('tfoot')).not.toBeNull()
  })

  it('los conteos de en rango y ocultos son los mismos con y sin filtro', () => {
    const { container } = montar(9)
    const leer = () => [
      container.querySelector('[data-ocultos-conteo]')?.textContent,
      container.querySelector('[data-en-rango-conteo]')?.textContent,
      container.querySelector('details:not([data-total-visible])')?.textContent,
    ]
    const sin = leer()
    expect(sin[0]).toBe('3 de 27 datos ocultos')
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'algebra' } })
    expect(leer()).toEqual(sin)
  })

  it('un curso oculto sigue diciendo «Oculto» cuando queda solo', () => {
    const { container } = montar(9)
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'fisica' } })
    const filas = container.querySelectorAll('tbody tr')
    expect(filas).toHaveLength(1)
    expect(filas[0].textContent).toContain('Oculto')
    expect(container.querySelector('tfoot')).toBeNull()
  })

  it('sin resultados: mensaje y «Borrar la búsqueda», que devuelve el foco al campo', () => {
    const { container } = montar(9)
    const campo = screen.getByRole('searchbox')
    fireEvent.change(campo, { target: { value: 'zzz' } })
    expect(screen.getByText('Ningún grupo coincide con «zzz».')).toBeTruthy()
    expect(container.querySelector('table')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Borrar la búsqueda' }))
    expect(document.activeElement).toBe(campo)
    expect((campo as HTMLInputElement).value).toBe('')
    expect(container.querySelectorAll('tbody tr')).toHaveLength(9)
  })

  it('la región de estado está siempre montada con la altura reservada, y con 0 resultados el aviso se dice una sola vez', () => {
    const { container } = montar(9)
    const estado = screen.getByRole('status')
    expect(estado.className).toContain('min-h-6')
    expect(estado.className).not.toContain('empty:sr-only')
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzz' } })
    expect(screen.getByRole('status')).toBe(estado)
    expect(estado.textContent).toBe('Ningún grupo coincide con «zzz».')
    expect(container.textContent?.split('Ningún grupo coincide con «zzz».').length).toBe(2)
    expect(container.textContent).not.toContain('Mostrando 0 de')
  })

  it('L29 (C455) · en la pantalla y en el nombre de la tabla no queda «curso»', () => {
    const { container } = montar(9)
    expect(screen.getByRole('table', { name: 'Grupos de la institución' })).toBeTruthy()
    // Los datos sembrados se llaman «Curso N»: se sacan las filas y queda solo el texto de la interfaz.
    container.querySelectorAll('tbody').forEach((cuerpo) => cuerpo.remove())
    expect(container.textContent).not.toMatch(/curso/i)
  })

  it('el botón y el campo miden al menos 44 px', () => {
    montar(9)
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzz' } })
    expect(screen.getByRole('button', { name: 'Borrar la búsqueda' }).className).toMatch(/min-h-11|h-11/)
    expect(screen.getByRole('searchbox').className).toMatch(/min-h-11|h-11/)
  })
})
