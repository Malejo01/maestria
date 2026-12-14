// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { ExplicacionMarkdown } from './explicacion-markdown'
import { TablaDeCursos } from './institucion/tabla-de-cursos'
import { ClassroomStudentDialog } from './classroom-student-dialog'
import { REGIONES } from '@/lib/textos'
import type { CursoVisible } from '@/lib/instituciones'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const esRegionConTeclado = (el: HTMLElement) => {
  expect(el.getAttribute('role')).toBe('region')
  expect(el.getAttribute('tabindex')).toBe('0')
}

describe('LS202 · zonas que se desplazan, con nombre y alcanzables con teclado', () => {
  it('el código de una explicación', () => {
    render(<ExplicacionMarkdown content={'```js\nconst a = 1\n```'} />)
    const region = screen.getByRole('region', { name: REGIONES.codigoDeLaExplicacion })
    esRegionConTeclado(region)
    expect(region.querySelector('pre code')?.textContent).toBe('const a = 1')
  })

  it('una fórmula en bloque de una explicación', () => {
    render(<ExplicacionMarkdown content={'$$\nx^2\n$$'} />)
    esRegionConTeclado(screen.getByRole('region', { name: REGIONES.formulaDeLaExplicacion }))
  })

  it('la tabla de cursos de la institución', () => {
    const curso: CursoVisible = {
      id: 1, curso: 'Curso 1', materia: 'M', docente: 'Docente Ejemplo', tareas: 1, alumnos: 8, entregas: 8,
      conDatosOcultos: false, temasFlojos: { cantidad: 0, nombres: [] }, enRango: {},
    }
    render(<TablaDeCursos vista={{ cursos: [curso], totales: { alumnos: 8, entregas: 8 } }} />)
    const region = screen.getByRole('region', { name: REGIONES.cursosDeLaInstitucion })
    esRegionConTeclado(region)
    expect(region.querySelector('table')).not.toBeNull()
  })

  it('la tabla de cuestionarios en la ficha del alumno del grupo', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          attempts: [
            { id: 1, mode: 'assignment', score: 80, passed: true, totalQuestions: 5, correctAnswers: 4, attemptNumber: 1, completedAt: '2026-12-01T10:00:00Z', assignmentTitle: 'Tarea de prueba' },
          ],
          topics: [], tips: [], aReforzar: [], practicasExtra: null,
        }),
      })),
    )
    render(<ClassroomStudentDialog classroomId={1} student={{ userId: 'stg-ls202-a', displayName: 'Alumno de prueba', isVerified: true }} onOpenChange={() => {}} />)
    const region = await waitFor(() => screen.getByRole('region', { name: REGIONES.intentosDelAlumno }))
    esRegionConTeclado(region)
    expect(region.querySelector('table')).not.toBeNull()
  })
})
