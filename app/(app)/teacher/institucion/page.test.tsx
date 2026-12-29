// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

const m = vi.hoisted(() => ({ vista: vi.fn(), docentes: vi.fn(), pendientes: vi.fn(), portal: vi.fn(), disponibles: vi.fn(), cursos: vi.fn() }))
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND') }, useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'coord' }) }))
vi.mock('@/lib/instituciones', async (original) => ({ ...(await original<typeof import('@/lib/instituciones')>()), institucionesActivas: () => true }))
vi.mock('@/lib/instituciones-server', () => ({ vistaDeCoordinacion: m.vista, docentesDeLaInstitucion: m.docentes, invitacionesPendientes: m.pendientes }))
vi.mock('@/lib/portal-institucion', () => ({ portalGlobalActivo: m.portal }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: m.disponibles, cursosDeLaDocente: m.cursos }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
// C605: la tarjeta del portal tiene sus tests en portal.l50c.test.tsx.
vi.mock('@/lib/portal-de-la-coordinacion-server', () => ({ portalDeLaCoordinacion: async () => null, materiasDelPortal: async () => null }))

import Pagina from './page'
import { INSTITUCION } from '@/lib/textos'

const c = INSTITUCION.coordinacion
const yo = { userId: 'coord', nombre: 'Dire', rol: 'coordinacion', seSumoEl: new Date() }
/** L56 (C676): los temas solo salen de los grupos, así que para verlos hace falta uno. */
const conUnGrupo = () =>
  m.vista.mockResolvedValue({ institucion: { id: 1, nombre: 'Instituto Demo' }, cursos: [{ id: 1, curso: 'C1', materia: 'M', docente: 'Ana', alumnos: null, tareas: 0, entregas: null, temasFlojos: null, enRango: {} }], totales: { alumnos: 0, entregas: 0 }, temasFlojos: [] })
const otra = { userId: 'd2', nombre: 'Ana', rol: 'docente', seSumoEl: new Date() }
const sigue = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
const invitar = () => screen.getByRole('heading', { name: INSTITUCION.invitar.titulo })
const grupos = () => screen.getByRole('heading', { name: 'Grupos del instituto' })

beforeEach(() => {
  m.vista.mockResolvedValue({ institucion: { id: 1, nombre: 'Instituto Demo' }, cursos: [], totales: { alumnos: 0, entregas: 0 }, temasFlojos: [] })
  m.pendientes.mockResolvedValue([])
  m.docentes.mockResolvedValue([yo])
  m.portal.mockReturnValue(true)
  m.disponibles.mockResolvedValue(true)
  m.cursos.mockResolvedValue([])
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
    conUnGrupo()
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

const invitarArriba = () => document.querySelector('header a[href="#invitar-a-un-docente"]')
const misCursos = () => screen.queryByRole('link', { name: 'Mis cursos del instituto' })

describe('/teacher/institucion · L37-b', () => {
  it('C514 · las invitaciones muestran la hora además del día', async () => {
    m.pendientes.mockResolvedValue([{ id: 7, estado: 'pendiente', creadaEl: new Date('2026-12-28T13:05:00.000Z'), venceEl: new Date('2027-01-04T13:05:00.000Z') }])
    const { container } = render(await Pagina())
    expect(container.textContent).toMatch(/a las 10:05/)
  })

  it('C511 · no está el enlace al seguimiento de ejemplo, ni con el portal prendido', async () => {
    render(await Pagina())
    expect(screen.queryByRole('link', { name: /ejemplo/i })).toBeNull()
    expect(document.querySelector('a[href="/teacher/institucion/seguimiento"]')).toBeNull()
  })

  it('C513 · la pantalla dice «grupos» e «instituto», nunca «institución»', async () => {
    conUnGrupo()
    m.docentes.mockResolvedValue([yo, otra])
    render(await Pagina())
    expect(screen.getByRole('heading', { name: 'Docentes del instituto' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Temas que más cuestan en todo el instituto' })).toBeTruthy()
    expect(document.querySelector('[data-coordinacion] h2')?.textContent).toBe('Grupos del instituto')
  })

  it('C515 · el encabezado tiene un enlace que baja al bloque de invitar', async () => {
    m.docentes.mockResolvedValue([yo, otra])
    render(await Pagina())
    expect(invitarArriba()?.textContent).toBe(INSTITUCION.invitar.titulo)
    expect(document.getElementById('invitar-a-un-docente')?.querySelector('[data-invitar-docente]')).not.toBeNull()
  })

  it('C515 · cuando «Invitar» ya va primero, no hay enlace', async () => {
    render(await Pagina())
    expect(invitarArriba()).toBeNull()
  })

  it('C515 · dice quién arma los cursos con link y quién maneja los programas', async () => {
    render(await Pagina())
    expect(screen.getByText('Los cursos con link los arma cada docente; los programas y el portal los maneja MaestrIA.')).toBeTruthy()
  })

  it('C515 · con cursos del instituto propios hay un enlace a ellos', async () => {
    m.cursos.mockResolvedValue([{ id: 1 }])
    render(await Pagina())
    expect(misCursos()?.getAttribute('href')).toBe('/teacher/institucion/cursos')
    expect(m.cursos).toHaveBeenCalledWith('coord')
  })

  it.each([
    ['sin cursos propios', () => m.cursos.mockResolvedValue([])],
    ['sin los cursos disponibles', () => { m.disponibles.mockResolvedValue(false); m.cursos.mockResolvedValue([{ id: 1 }]) }],
    ['si la lectura falla', () => m.cursos.mockRejectedValue(new Error('x'))],
  ])('C515 · %s no hay enlace y la pantalla se ve igual', async (_n, preparar) => {
    preparar()
    render(await Pagina())
    expect(misCursos()).toBeNull()
    expect(grupos()).toBeTruthy()
  })
})
