import { beforeEach, describe, expect, it, vi } from 'vitest'

/** EQD8.1 · Que era parte lo dice el servidor, y solo de quien pregunta. */
const m = vi.hoisted(() => ({ sql: vi.fn(), viewer: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/auth-session', () => ({ getViewer: m.viewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/invitacion-al-entrar-server', () => ({ pendientesDelGrupo: vi.fn(async () => []) }))

import { vistaDelGrupo } from './vista-del-grupo-server'

let miembro: boolean
beforeEach(() => {
  miembro = false
  m.viewer.mockResolvedValue({ id: 'alumna-1', isGuest: false, displayName: 'Sofi' })
  m.sql.mockReset()
  m.sql.mockImplementation(async (t: string[]) => (t.join('?').includes('classroom_members') ? (miembro ? [{ n: 1 }] : []) : [{ id: 3, status: 'closed' }]))
})

describe('grupo cerrado', () => {
  it('quien era parte', async () => {
    miembro = true
    expect(await vistaDelGrupo('ABC234')).toMatchObject({ ok: false, status: 403, eraParte: true })
    const llamada = m.sql.mock.calls[1]
    expect(llamada.slice(1)).toEqual([3, 'alumna-1'])
    expect((llamada[0] as string[]).join('?')).toContain("status = 'active'")
  })
  it('quien no, y sin identidad: la respuesta de siempre', async () => {
    const afuera = await vistaDelGrupo('ABC234')
    expect(Object.keys(afuera)).toEqual(['ok', 'status', 'error'])
    m.viewer.mockResolvedValue(null)
    expect(await vistaDelGrupo('ABC234')).toEqual(afuera)
  })
  it('si no se puede saber quién es, la respuesta de siempre', async () => {
    m.viewer.mockRejectedValue(new Error('x'))
    expect(await vistaDelGrupo('ABC234')).toMatchObject({ ok: false, status: 403 })
  })
})
