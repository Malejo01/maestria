// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { AccesosGrandes } from './accesos-grandes'
import { ACCESOS_GRANDES as T } from '@/lib/textos'

const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace: vi.fn() }) }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  push.mockClear()
})

const alumno = (userId: string, nombre: string) => ({
  clave: `alumno-${userId}`,
  userId,
  pendiente: null,
  nombre,
  pertenencias: [{ grupoId: 1, grupo: '3.º B', materia: 'Matemática', particular: false }],
})

describe('AccesosGrandes (AN3)', () => {
  it('son cuatro accesos, cada uno a su destino y con su data-recorrido', () => {
    render(<AccesosGrandes vista="alumnos" />)
    const destinos: [string, string, string][] = [
      [T.generar, '/teacher?seccion=tareas&armar=1', 'acceso-generar'],
      [T.agregarAlumno, '/teacher?seccion=alumnos&vista=alumnos&agregar=1', 'acceso-agregar-alumno'],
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

  it('el buscador lee los alumnos al enfocarlo, una sola vez, y Enter abre la ficha', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ alumnos: [alumno('u7', 'Mónica Paz'), alumno('u8', 'Nico Gil')] }), { status: 200 }))
    vi.stubGlobal('fetch', f)
    render(<AccesosGrandes vista="alumnos" />)
    expect(f).not.toHaveBeenCalled()
    const campo = screen.getByRole('combobox', { name: 'Buscar alumno' })
    fireEvent.focus(campo)
    fireEvent.focus(campo)
    await waitFor(() => expect(f).toHaveBeenCalledTimes(1))
    expect(f).toHaveBeenCalledWith('/api/teacher/alumnos', undefined)
    fireEvent.change(campo, { target: { value: 'monica' } })
    await screen.findByRole('option')
    fireEvent.keyDown(campo, { key: 'Enter' })
    expect(push).toHaveBeenCalledWith('/teacher/alumnos/u7')
  })

  it('el buscador no lee al pasar por los links; avisa que carga y, si falla, deja reintentar', async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(new Response('{}', { status: 500 }))
      .mockResolvedValue(new Response(JSON.stringify({ alumnos: [alumno('u7', 'Mónica Paz')] }), { status: 200 }))
    vi.stubGlobal('fetch', f)
    render(<AccesosGrandes vista="alumnos" />)
    fireEvent.focus(screen.getByRole('link', { name: T.generar }))
    expect(f).not.toHaveBeenCalled()
    fireEvent.focus(screen.getByRole('combobox', { name: 'Buscar alumno' }))
    expect((await screen.findByRole('alert')).textContent).toContain(T.buscador.fallo)
    fireEvent.click(screen.getByRole('button', { name: T.buscador.reintentar }))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    expect(f).toHaveBeenCalledTimes(2)
  })
})
