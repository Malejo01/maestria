// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

const m = vi.hoisted(() => ({ vista: vi.fn(), docentes: vi.fn(), pendientes: vi.fn() }))
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND') }, useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'coord' }) }))
vi.mock('@/lib/instituciones', async (original) => ({ ...(await original<typeof import('@/lib/instituciones')>()), institucionesActivas: () => true }))
vi.mock('@/lib/instituciones-server', () => ({ vistaDeCoordinacion: m.vista, docentesDeLaInstitucion: m.docentes, invitacionesPendientes: m.pendientes }))
vi.mock('@/lib/portal-institucion', () => ({ portalGlobalActivo: () => false }))

import Pagina from './page'
import { INSTITUCION } from '@/lib/textos'

const c = INSTITUCION.coordinacion
const yo = { userId: 'coord', nombre: 'Dire', rol: 'coordinacion', seSumoEl: new Date() }
const otra = { userId: 'd2', nombre: 'Ana', rol: 'docente', seSumoEl: new Date() }
const sigue = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
const invitar = () => screen.getByRole('heading', { name: INSTITUCION.invitar.titulo })
const grupos = () => screen.getByRole('heading', { name: 'Grupos de la institución' })

beforeEach(() => {
  m.vista.mockResolvedValue({ institucion: { id: 1, nombre: 'Instituto Demo' }, cursos: [], totales: { alumnos: 0, entregas: 0 }, temasFlojos: [] })
  m.pendientes.mockResolvedValue([])
  m.docentes.mockResolvedValue([yo])
})
afterEach(cleanup)

describe('/teacher/institucion · L28-c (C450 y C452)', () => {
  it('el título y el estado vacío dicen qué se cuenta', async () => {
    render(await Pagina())
    expect(grupos()).toBeTruthy()
    expect(screen.getByText('Acá se cuentan los grupos donde tus docentes mandan tareas. Los cursos con link del programa todavía no aparecen.')).toBeTruthy()
  })

  it('sin otros docentes: «Invitar» va primero, con la línea para empezar, y los temas no se muestran', async () => {
    render(await Pagina())
    expect(sigue(invitar(), grupos())).toBe(true)
    expect(screen.getByText('Empezá por invitar a tus docentes.')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: c.temasTitulo })).toBeNull()
    expect(screen.getAllByRole('heading', { name: INSTITUCION.invitar.titulo })).toHaveLength(1)
  })

  it('con otros docentes: el orden de siempre, con temas y sin la línea', async () => {
    m.docentes.mockResolvedValue([yo, otra])
    render(await Pagina())
    const temas = screen.getByRole('heading', { name: c.temasTitulo })
    expect(sigue(grupos(), temas)).toBe(true)
    expect(sigue(temas, invitar())).toBe(true)
    expect(screen.queryByText('Empezá por invitar a tus docentes.')).toBeNull()
    expect(screen.getAllByRole('heading', { name: INSTITUCION.invitar.titulo })).toHaveLength(1)
  })

  it('sin otros docentes pero con grupos propios chicos: no queda un enlace a los temas, que no están', async () => {
    const curso = { id: 1, curso: 'C1', materia: 'M', docente: 'Dire', alumnos: null, tareas: 0, entregas: null, temasFlojos: null, enRango: {} }
    m.vista.mockResolvedValue({ institucion: { id: 1, nombre: 'Instituto Demo' }, cursos: [curso], totales: { alumnos: 0, entregas: 0 }, temasFlojos: [] })
    render(await Pagina())
    expect(document.querySelector('[data-ocultos-conteo]')).not.toBeNull()
    expect(document.querySelector('[data-casi-todo-oculto]')).toBeNull()
    expect(document.querySelector('a[href="#coordinacion-temas"]')).toBeNull()
  })
})
