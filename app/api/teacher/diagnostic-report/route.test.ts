import { ERRORES_API } from '@/lib/textos'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  getAdminViewer: vi.fn(),
  loadCourseDiagnostic: vi.fn(),
  sql: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getAdminViewer: m.getAdminViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/diagnostic-report-server', () => ({ loadCourseDiagnostic: m.loadCourseDiagnostic }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))

import { GET } from './route'

const get = (query = '') => GET(new Request(`http://x/api/teacher/diagnostic-report${query}`))

beforeEach(() => {
  vi.clearAllMocks()
  m.getAdminViewer.mockResolvedValue({ id: 'admin' })
  m.loadCourseDiagnostic.mockResolvedValue({ unidades: [] })
  m.sql.mockResolvedValue([])
})

describe('GET /api/teacher/diagnostic-report · solo admin (AD1)', () => {
  it('un no admin (docente, alumno, sin sesión): 404 «No encontrado» y no lee datos', async () => {
    m.getAdminViewer.mockResolvedValue(null)
    const res = await get()
    expect(res.status).toBe(404)
    expect((await res.json()).error).toBe(ERRORES_API.noEncontrado)
    expect(m.loadCourseDiagnostic).not.toHaveBeenCalled()
    expect(m.sql).not.toHaveBeenCalled()
  })

  it('un no admin tampoco lee con ?programa', async () => {
    m.getAdminViewer.mockResolvedValue(null)
    expect((await get('?programa=5')).status).toBe(404)
    expect(m.sql).not.toHaveBeenCalled()
    expect(m.loadCourseDiagnostic).not.toHaveBeenCalled()
  })

  it('?acceso=1 para un admin: {admin:true}, sin leer datos', async () => {
    const res = await get('?acceso=1')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ admin: true })
    expect(m.loadCourseDiagnostic).not.toHaveBeenCalled()
    expect(m.sql).not.toHaveBeenCalled()
  })

  it('?acceso=1 para un no admin: 200 {admin:false}, sin leer datos', async () => {
    m.getAdminViewer.mockResolvedValue(null)
    const res = await get('?acceso=1')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ admin: false })
    expect(m.loadCourseDiagnostic).not.toHaveBeenCalled()
    expect(m.sql).not.toHaveBeenCalled()
  })

  it('un admin sin ?programa recibe el reporte sin consultar materias', async () => {
    const res = await get()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ report: { unidades: [] } })
    expect(m.loadCourseDiagnostic).toHaveBeenCalledWith({ programa: null })
    expect(m.sql).not.toHaveBeenCalled()
  })
})

describe('GET /api/teacher/diagnostic-report · ?programa', () => {
  it('materia que no es del admin: 404 y no arma el reporte', async () => {
    m.sql.mockResolvedValue([])
    const res = await get('?programa=5')
    expect(res.status).toBe(404)
    expect(m.loadCourseDiagnostic).not.toHaveBeenCalled()
    const valores = m.sql.mock.calls[0].slice(1)
    expect(valores).toContain('admin')
    expect(valores).toContain(5)
  })

  it.each(['abc', '0', '-3', '1.5'])('?programa=%s inválido: 404 sin consultar la base', async (v) => {
    const res = await get(`?programa=${v}`)
    expect(res.status).toBe(404)
    expect(m.sql).not.toHaveBeenCalled()
    expect(m.loadCourseDiagnostic).not.toHaveBeenCalled()
  })

  it('?programa propio: lo lee contra sus unidades y temas', async () => {
    m.sql.mockResolvedValue([{ subject_name: 'Física', units: [{ name: 'U1', topics: [{ name: 'Fuerza' }, { name: 5 }] }, { topics: [] }] }])
    const res = await get('?programa=5')
    expect(res.status).toBe(200)
    expect(m.loadCourseDiagnostic).toHaveBeenCalledWith({
      programa: { materia: 'Física', unidades: [{ nombre: 'U1', temas: ['Fuerza'] }] },
    })
  })

  it('un error del servidor: 500', async () => {
    m.loadCourseDiagnostic.mockRejectedValue(new Error('boom'))
    expect((await get()).status).toBe(500)
  })
})
