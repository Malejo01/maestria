// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { AccesosGrandes } from './accesos-grandes'
import { ACCESOS_GRANDES as T } from '@/lib/textos'

const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace: vi.fn() }) }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  push.mockClear()
})


describe('AccesosGrandes (AN3)', () => {
  it('son cuatro accesos, cada uno a su destino y con su data-recorrido', () => {
    render(<AccesosGrandes vista="alumnos" />)
    const destinos: [string, string, string][] = [
      [T.generar, '/teacher?seccion=tareas&armar=1', 'acceso-generar'],
      [T.agregarAlumno, '/teacher?seccion=alumnos&vista=alumnos&agregar=1', 'alumno'],
      [T.misTareas, '/teacher?seccion=tareas', 'acceso-mis-tareas'],
      [T.misAlumnos, '/teacher?seccion=alumnos&vista=alumnos', 'acceso-mis-alumnos'],
    ]
    for (const [nombre, href, recorrido] of destinos) {
      const link = screen.getByRole('link', { name: nombre })
      expect(link.getAttribute('href')).toBe(href)
      expect(link.getAttribute('data-recorrido')).toBe(recorrido)
      // 56 px de alto como mínimo.
      expect(link.className).toContain('min-h-14')
    }
    expect(screen.getAllByRole('link')).toHaveLength(4)
  })

  it('L27 (C443) · el acceso principal dice «Armar tarea», no «Generar»', () => {
    render(<AccesosGrandes vista="alumnos" />)
    expect(screen.getByRole('link', { name: 'Armar tarea' }).getAttribute('data-recorrido')).toBe('acceso-generar')
    expect(screen.queryByRole('link', { name: 'Generar' })).toBeNull()
  })

  it('con el perfil de cursos, el cuarto es «Mis cursos»', () => {
    render(<AccesosGrandes vista="grupos" />)
    expect(screen.getByRole('link', { name: T.misCursos }).getAttribute('href')).toBe('/teacher?seccion=alumnos&vista=grupos')
    expect(screen.queryByRole('link', { name: T.misAlumnos })).toBeNull()
  })

  it('sin saber la vista, el cuarto es un placeholder del mismo alto y no hay texto que cambie', () => {
    const { container } = render(<AccesosGrandes vista={null} />)
    expect(screen.getAllByRole('link')).toHaveLength(3)
    const hueco = container.querySelector('[data-acceso-pendiente]')
    expect(hueco?.className).toContain('min-h-14')
    expect(hueco?.getAttribute('aria-hidden')).toBe('true')
  })

  it('BD13: «Hoy» no trae buscador propio ni pide los alumnos; un solo «Agregar alumno»', () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    render(<AccesosGrandes vista="alumnos" />)
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(screen.queryByRole('searchbox')).toBeNull()
    expect(screen.queryByPlaceholderText('Buscar un alumno por nombre')).toBeNull()
    expect(screen.getAllByRole('link', { name: T.agregarAlumno })).toHaveLength(1)
    expect(f).not.toHaveBeenCalled()
  })
})

describe('EQB29.2 · el segundo acceso según la modalidad', () => {
  it('curso: «Crear curso», a la ruta que abre el diálogo', () => {
    render(<AccesosGrandes vista="grupos" crearCurso />)
    expect(screen.getByRole('link', { name: 'Crear curso' }).getAttribute('href')).toBe('/teacher?seccion=alumnos&vista=grupos&crear=grupo')
    expect(screen.queryByRole('link', { name: T.agregarAlumno })).toBeNull()
  })
  it('particular: «Agregar alumno», como estaba', () => {
    render(<AccesosGrandes vista="alumnos" crearCurso={false} />)
    expect(screen.getByRole('link', { name: T.agregarAlumno })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Crear curso' })).toBeNull()
  })
  it('sin saberlo todavía, un hueco del mismo alto', () => {
    const { container } = render(<AccesosGrandes vista={null} crearCurso={null} />)
    expect(container.querySelectorAll('[data-acceso-pendiente]')).toHaveLength(2)
  })
})

describe('L62 (ux74-2) · quien solo tiene cursos del instituto', () => {
  it.each(['grupos', 'alumnos', null] as const)('«Mis cursos» va a los cursos del instituto (vista %s)', (vista) => {
    render(<AccesosGrandes vista={vista} soloCursosDelInstituto />)
    expect(screen.getByRole('link', { name: 'Mis cursos' }).getAttribute('href')).toBe('/teacher/institucion/cursos')
    expect(screen.queryByRole('link', { name: 'Mis alumnos' })).toBeNull()
    cleanup()
  })
  it('con materias propias, «Mis cursos» sigue yendo a sus grupos', () => {
    render(<AccesosGrandes vista="grupos" />)
    expect(screen.getByRole('link', { name: 'Mis cursos' }).getAttribute('href')).toBe('/teacher?seccion=alumnos&vista=grupos')
  })
})

describe('L62 (ux74-2) · el segundo acceso de quien solo tiene cursos del instituto', () => {
  it.each([true, false, null])('crea el curso en los cursos del instituto (crearCurso %s)', (crearCurso) => {
    render(<AccesosGrandes vista="alumnos" crearCurso={crearCurso} soloCursosDelInstituto />)
    expect(screen.getByRole('link', { name: 'Crear curso' }).getAttribute('href')).toBe('/teacher/institucion/cursos')
    expect(screen.queryByRole('link', { name: T.agregarAlumno })).toBeNull()
    cleanup()
  })
  it('con materias propias queda igual', () => {
    render(<AccesosGrandes vista="grupos" crearCurso />)
    expect(screen.getByRole('link', { name: 'Crear curso' }).getAttribute('href')).toBe('/teacher?seccion=alumnos&vista=grupos&crear=grupo')
    cleanup()
    render(<AccesosGrandes vista="alumnos" />)
    expect(screen.getByRole('link', { name: T.agregarAlumno }).getAttribute('href')).toBe('/teacher?seccion=alumnos&vista=alumnos&agregar=1')
  })
})
