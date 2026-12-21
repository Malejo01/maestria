import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  admin: vi.fn(),
  obtener: vi.fn(),
  programas: vi.fn(),
  duenos: vi.fn(),
  invitaciones: vi.fn(),
  docentes: vi.fn(),
  captura: vi.fn(),
  docentesProps: vi.fn(),
  comoVa: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
}))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: 'localhost' }) }))
vi.mock('next/navigation', () => ({ notFound: m.notFound }))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: m.admin }))
vi.mock('@/lib/instituciones', () => ({ institucionesActivas: () => true }))
vi.mock('@/lib/instituciones-admin-server', () => ({ invitacionesDelInstituto: m.invitaciones, docentesDelInstituto: m.docentes }))
vi.mock('@/lib/portal-institucion', () => ({ portalGlobalActivo: () => true }))
vi.mock('@/lib/portal-institucion-server', () => ({ obtenerInstitucion: m.obtener, institutoDeLosProgramas: m.duenos }))
vi.mock('@/lib/programas-compartidos-server', () => ({ listarProgramas: m.programas }))
vi.mock('@/lib/como-va-el-instituto-server', () => ({ comoVaElInstituto: m.comoVa }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.captura }))
vi.mock('@/components/admin/instituciones/editor-de-institucion', () => ({ EditorDeInstitucion: () => <div data-editor /> }))
vi.mock('@/components/admin/instituciones/como-va-el-instituto', () => ({ ComoVaElInstituto: () => <div data-como-va /> }))
vi.mock('@/components/admin/instituciones/docentes-del-instituto', () => ({
  DocentesDelInstituto: (p: unknown) => {
    m.docentesProps(p)
    return <div data-docentes />
  },
}))

import { renderToStaticMarkup } from 'react-dom/server'
import Pagina from './page'

const params = Promise.resolve({ id: '7' })

beforeEach(() => {
  vi.clearAllMocks()
  m.admin.mockResolvedValue({ id: 'admin' })
  m.obtener.mockResolvedValue({ id: 7, nombre: 'Instituto Ejemplo', slug: 'ejemplo' })
  m.programas.mockResolvedValue([])
  m.duenos.mockResolvedValue({})
  m.invitaciones.mockResolvedValue([{ id: 1, creadaEl: new Date('2026-12-01T12:00:00Z'), venceEl: new Date('2026-12-08T12:00:00Z'), estado: 'vigente' }])
  m.comoVa.mockResolvedValue([{ programaId: 1, nombre: 'P', entraron: 1, aceptaron: 0, sobre: 'todos', diagnostico: 0, practicaron: 0 }])
  m.docentes.mockResolvedValue([{ userId: 'secreto-1', nombre: 'Docente Uno', rol: 'docente', seSumoEl: new Date() }])
})

describe('/admin/instituciones/[id] (CW1)', () => {
  it('dibuja la sección de docentes y NO le pasa el userId de nadie al cliente', async () => {
    const html = renderToStaticMarkup(await Pagina({ params }))
    expect(html).toContain('data-docentes')
    expect(JSON.stringify(m.docentesProps.mock.calls[0][0])).not.toContain('secreto-1')
  })

  it('si la lectura de docentes falla: la sección no se dibuja, el resto sí, y el error queda registrado', async () => {
    m.docentes.mockRejectedValue(new Error('base caída'))
    const html = renderToStaticMarkup(await Pagina({ params }))
    expect(html).not.toContain('data-docentes')
    expect(html).toContain('data-editor')
    expect(m.captura).toHaveBeenCalledTimes(1)
  })

  it('si falla la de invitaciones: lo mismo', async () => {
    m.invitaciones.mockRejectedValue(new Error('base caída'))
    const html = renderToStaticMarkup(await Pagina({ params }))
    expect(html).not.toContain('data-docentes')
    expect(html).toContain('data-editor')
  })

  it('quien no es admin: 404 sin leer nada', async () => {
    m.admin.mockResolvedValue(null)
    await expect(Pagina({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(m.obtener).not.toHaveBeenCalled()
  })
})

describe('/admin/instituciones/[id] (CX3)', () => {
  it('dibuja «Cómo les va» después de las docentes', async () => {
    const html = renderToStaticMarkup(await Pagina({ params }))
    expect(html.indexOf('data-como-va')).toBeGreaterThan(html.indexOf('data-docentes'))
    expect(m.comoVa).toHaveBeenCalledWith(7)
  })
  it('sin slug no lee ni dibuja', async () => {
    m.obtener.mockResolvedValue({ id: 7, nombre: 'Instituto Ejemplo', slug: null })
    const html = renderToStaticMarkup(await Pagina({ params }))
    expect(html).not.toContain('data-como-va')
    expect(m.comoVa).not.toHaveBeenCalled()
  })
  it('sin programas asignados o sin migración, no se dibuja', async () => {
    for (const v of [[], 'sin_migracion']) {
      m.comoVa.mockResolvedValue(v)
      expect(renderToStaticMarkup(await Pagina({ params }))).not.toContain('data-como-va')
    }
  })
  it('si la lectura falla: no se dibuja, el resto sí, y se avisa', async () => {
    m.comoVa.mockRejectedValue(new Error('base caída'))
    const html = renderToStaticMarkup(await Pagina({ params }))
    expect(html).not.toContain('data-como-va')
    expect(html).toContain('data-editor')
    expect(html).toContain('data-docentes')
    expect(m.captura).toHaveBeenCalledTimes(1)
  })
})
