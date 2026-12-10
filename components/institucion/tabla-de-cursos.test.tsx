// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { TablaDeCursos } from './tabla-de-cursos'
import type { CursoVisible } from '@/lib/instituciones'

afterEach(cleanup)

const curso = (id: number, alumnos: number | null): CursoVisible => ({
  id, curso: `Curso ${id}`, materia: 'M', docente: 'Docente Ejemplo', tareas: 1, alumnos, entregas: alumnos,
  conDatosOcultos: alumnos === null, temasFlojos: alumnos === null ? null : { cantidad: 0, nombres: [] },
})

describe('TablaDeCursos', () => {
  it('con 0 ocultos no hay conteo ni details', () => {
    const { container } = render(<TablaDeCursos vista={{ cursos: [curso(1, 8)], totales: { alumnos: 8, entregas: 8 } }} />)
    expect(container.querySelector('details')).toBeNull()
    expect(container.querySelector('[data-ocultos-conteo]')).toBeNull()
  })

  it('con ocultos: conteo, details, sr-only corto y total con colSpan', () => {
    const { container } = render(<TablaDeCursos vista={{ cursos: [curso(1, null), curso(2, 8)], totales: { alumnos: 8, entregas: 8 } }} />)
    expect(container.querySelector('details')).not.toBeNull()
    expect(container.querySelector('[data-ocultos-conteo]')?.textContent).toBe('3 de 6 datos ocultos')
    expect(container.querySelector('.sr-only')?.textContent).toBe('Oculto por privacidad')
    expect(container.querySelector('[title]')).toBeNull()
    const fila = container.querySelector('tfoot tr')!
    expect(fila.querySelector('th[colspan="3"]')?.className).toContain('sm:table-cell')
    expect(fila.textContent).toContain('no es el total de la institución')
  })

  it('el docente del subtítulo es aria-hidden', () => {
    const { container } = render(<TablaDeCursos vista={{ cursos: [curso(1, 8)], totales: { alumnos: 8, entregas: 8 } }} />)
    expect(container.querySelector('tbody th [aria-hidden="true"]')?.textContent).toBe('Docente Ejemplo')
  })
})
