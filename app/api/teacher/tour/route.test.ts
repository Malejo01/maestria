import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS302b · el recorrido guiado del docente: sin docente 401 y no toca la base; GET lee lo suyo; POST lo marca sólo en su fila (y 404 si no existe); si falla la base, 500. */
const m = vi.hoisted(() => ({ docente: { id: 'docente-1' } as { id: string } | null, filas: [] as unknown[], lanza: false, consultas: [] as { texto: string; valores: unknown[] }[] }))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => m.docente) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (p: TemplateStringsArray, ...valores: unknown[]) => {
    m.consultas.push({ texto: p.join('?'), valores })
    if (m.lanza) throw new Error('boom')
    return m.filas
  }),
}))

import { GET, POST } from './route'

beforeEach(() => {
  m.docente = { id: 'docente-1' }
  m.filas = [{ teacher_tour_seen_at: null }]
  m.lanza = false
  m.consultas = []
})

describe('/api/teacher/tour', () => {
  it('GET sin docente: 401 y no consulta', async () => {
    m.docente = null
    expect((await GET()).status).toBe(401)
    expect(m.consultas).toHaveLength(0)
  })
  it('GET camino feliz: lee la fila de la docente', async () => {
    m.filas = [{ teacher_tour_seen_at: '2026-12-01T10:00:00Z' }]
    expect(await (await GET()).json()).toEqual({ seenAt: '2026-12-01T10:00:00Z' })
    expect(m.consultas[0].valores).toEqual(['docente-1'])
  })
  it('GET falla la base: 500', async () => {
    m.lanza = true
    expect((await GET()).status).toBe(500)
  })
  it('POST sin docente: 401 y no escribe', async () => {
    m.docente = null
    expect((await POST()).status).toBe(401)
    expect(m.consultas).toHaveLength(0)
  })
  it('POST camino feliz: marca sólo la fila de la docente y conserva la fecha previa', async () => {
    m.filas = [{ teacher_tour_seen_at: '2026-12-01T10:00:00Z' }]
    expect(await (await POST()).json()).toEqual({ seenAt: '2026-12-01T10:00:00Z' })
    expect(m.consultas[0].texto).toMatch(/COALESCE\(teacher_tour_seen_at, NOW\(\)\)/)
    expect(m.consultas[0].valores).toEqual(['docente-1'])
  })
  it('POST usuario inexistente: 404', async () => {
    m.filas = []
    expect((await POST()).status).toBe(404)
  })
  it('POST falla la base: 500', async () => {
    m.lanza = true
    expect((await POST()).status).toBe(500)
  })
})
