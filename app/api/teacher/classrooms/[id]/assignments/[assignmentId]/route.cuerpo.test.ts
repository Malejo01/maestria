import { describe, expect, it, vi } from 'vitest'

/** LS278 · un cuerpo que no es JSON no es un error del servidor: 400 (como el join de LS272). */
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => ({ id: 'irina', email: 'i@x' })) }))
vi.mock('@/lib/classrooms-server', () => ({
  getOwnedClassroom: vi.fn(async () => ({ id: 4 })),
  parseOptionalDate: vi.fn(),
  parseOptionalPositiveInt: vi.fn(),
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/alumnos-docente-server', () => ({ invitadosSinEntrarDelGrupo: async () => [] }))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: async (f: unknown[]) => f }))
vi.mock('@/lib/db', () => ({ sql: async () => [{ id: 10, opens_at: null, due_at: null, max_attempts: null }] }))

import { PATCH } from './route'

describe('PATCH assignments/[assignmentId] · cuerpo roto', () => {
  it('un cuerpo que no es JSON da 400, no 500', async () => {
    const res = await PATCH(new Request('http://x', { method: 'PATCH', body: 'esto no es json' }), {
      params: Promise.resolve({ id: '4', assignmentId: '10' }),
    })
    expect(res.status).toBe(400)
  })
})
