import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  disponibles: vi.fn(),
  cursos: vi.fn(),
  leer: vi.fn(),
  getTeacherViewer: vi.fn(),
  getAdminViewer: vi.fn(),
  miInstitucion: vi.fn(),
  portal: vi.fn(),
  materias: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
}))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: m.disponibles, cursosDeLaDocente: m.cursos, leerVistaDelCurso: m.leer }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: m.getTeacherViewer, getAdminViewer: m.getAdminViewer }))
vi.mock('@/lib/instituciones-server', () => ({ miInstitucion: m.miInstitucion }))
vi.mock('@/lib/portal-institucion', () => ({ portalGlobalActivo: m.portal }))
vi.mock('@/lib/portal-institucion-server', () => ({ materiasDelInstitutoParaEjemplo: m.materias }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('next/navigation', () => ({ notFound: m.notFound }))
vi.mock('next/link', () => ({ default: () => null }))

import Pagina from './page'

const VISTA = { cursoId: 4, curso: 'A', programa: 'P', comparten: 0, alumnos: [] }
const props = (q: Record<string, string> = {}) => ({ searchParams: Promise.resolve(q) })
const esReal = (el: unknown) => JSON.stringify(el, (_k, v) => (typeof v === 'function' ? undefined : v)).includes('data-seguimiento-real')

beforeEach(() => {
  vi.clearAllMocks()
  m.disponibles.mockResolvedValue(true)
  m.getAdminViewer.mockResolvedValue(null)
  m.getTeacherViewer.mockResolvedValue({ id: 'doc-1' })
  m.miInstitucion.mockResolvedValue({ id: 1, nombre: 'I', rol: 'docente' })
  m.cursos.mockResolvedValue([{ id: 4, nombre: 'A' }])
  m.leer.mockResolvedValue(VISTA)
  m.portal.mockReturnValue(true)
  m.materias.mockResolvedValue(null)
})

describe('/teacher/institucion/seguimiento (BZ3)', () => {
  it('docente con cursos y llaves: la vista real, leída con SU id', async () => {
    const el = await Pagina(props())
    expect(esReal(el)).toBe(true)
    expect(m.leer).toHaveBeenCalledWith('doc-1', 4)
  })

  it('?curso= de otra docente, cerrado o que dejó de cumplir: 404', async () => {
    m.leer.mockResolvedValue(null)
    await expect(Pagina(props({ curso: '99' }))).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(Pagina(props({ curso: 'abc' }))).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('sin ?curso= salta los cursos que ya no cumplen y abre el primero que sí', async () => {
    m.cursos.mockResolvedValue([{ id: 1, nombre: 'X' }, { id: 4, nombre: 'A' }])
    m.leer.mockResolvedValueOnce(null).mockResolvedValueOnce(VISTA)
    expect(esReal(await Pagina(props()))).toBe(true)
  })

  it('la admin ve el ejemplo aunque tenga cursos: no lee ninguno', async () => {
    m.getAdminViewer.mockResolvedValue({ id: 'admin' })
    const el = await Pagina(props())
    expect(esReal(el)).toBe(false)
    expect(m.cursos).not.toHaveBeenCalled()
    expect(m.leer).not.toHaveBeenCalled()
  })

  it('sin cursos: el ejemplo de BV6 (la coordinación sigue entrando)', async () => {
    m.cursos.mockResolvedValue([])
    m.miInstitucion.mockResolvedValue({ id: 1, nombre: 'I', rol: 'coordinacion' })
    expect(esReal(await Pagina(props()))).toBe(false)
  })

  it('sin las llaves: como hoy (ni mira los cursos); una docente sin rol de coordinación, 404', async () => {
    m.disponibles.mockResolvedValue(false)
    await expect(Pagina(props())).rejects.toThrow('NEXT_NOT_FOUND')
    expect(m.cursos).not.toHaveBeenCalled()
    expect(m.leer).not.toHaveBeenCalled()
  })
})
