/** L59 · O1: el admin quita a un docente de un instituto y se cierran sus cursos. Datos ficticios. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  admin: vi.fn(),
  filas: [] as { user_id: string; rol: string }[],
  sql: vi.fn(),
  transaccion: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getAdminViewer: m.admin }))
vi.mock('@/lib/db', () => ({ sql: Object.assign(m.sql, { transaction: m.transaccion }) }))
vi.mock('@/lib/instituciones', async (o) => ({ ...(await o<typeof import('@/lib/instituciones')>()), institucionesActivas: () => true }))
vi.mock('@/lib/valvulas-institucion', () => ({ tieneLa066: async () => true, tieneLa076: async () => true, olvidarLa066: () => {} }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { DELETE } from './route'

const borrar = (id = '3', userId = 'doc-1') => DELETE(new Request('http://x'), { params: Promise.resolve({ id, userId }) })
const consultas = () => m.sql.mock.calls.map((c) => ({ texto: (c[0] as string[]).join('?'), valores: c.slice(1) }))

beforeEach(() => {
  vi.clearAllMocks()
  m.admin.mockResolvedValue({ id: 'admin' })
  m.filas = [{ user_id: 'doc-1', rol: 'docente' }]
  m.sql.mockImplementation((t: string[]) => (t.join('?').includes('SELECT user_id, rol') ? Promise.resolve(m.filas) : Promise.resolve([])))
  m.transaccion.mockResolvedValue([[], [], [{ user_id: 'doc-1' }]])
})

describe('DELETE docente del instituto (admin)', () => {
  it('sin ser admin, 404 y no lee nada', async () => {
    m.admin.mockResolvedValue(null)
    expect((await borrar()).status).toBe(404)
    expect(m.sql).not.toHaveBeenCalled()
  })

  it('un docente de otro instituto, 404 y no cierra nada', async () => {
    m.filas = []
    expect((await borrar('4')).status).toBe(404)
    expect(consultas()[0].valores).toEqual([4, 'doc-1'])
    expect(m.transaccion).not.toHaveBeenCalled()
  })

  it('id ilegible, 404', async () => {
    expect((await borrar('x')).status).toBe(404)
    expect(m.sql).not.toHaveBeenCalled()
  })

  it('a la coordinación no, 409', async () => {
    m.filas = [{ user_id: 'doc-1', rol: 'coordinacion' }]
    expect((await borrar()).status).toBe(409)
    expect(m.transaccion).not.toHaveBeenCalled()
  })

  it('quita y cierra sus cursos de ese instituto en una transacción', async () => {
    expect((await borrar()).status).toBe(204)
    expect(m.transaccion).toHaveBeenCalledTimes(1)
    const cierre = consultas().find((c) => c.texto.includes('UPDATE cursos_institucion SET cerrado_el = NOW()'))
    expect(cierre?.valores).toEqual(['doc-1', 3])
  })

  it('si falla la base, 500', async () => {
    m.transaccion.mockRejectedValue(new Error('caída'))
    expect((await borrar()).status).toBe(500)
  })
})
