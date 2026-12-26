import { describe, expect, it, vi } from 'vitest'

/** EQC8.2 · «Quién falta» marca a quien entró al grupo después del vencimiento; no lo esconde. */
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => ({ id: 'irina', email: 'i@x' })) }))
vi.mock('@/lib/classrooms-server', () => ({ getOwnedClassroom: vi.fn(async () => ({ id: 4 })), parseOptionalDate: vi.fn(), parseOptionalPositiveInt: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/alumnos-docente-server', () => ({
  invitadosSinEntrarDelGrupo: async () => [{ id: 9, nombre: 'Camila', creadaEl: '2026-12-01T00:00:00Z' }, { id: 12, nombre: 'Dani', creadaEl: '2026-12-09T00:00:00Z' }],
}))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: async (filas: unknown[]) => filas }))
vi.mock('@/lib/db', () => ({
  sql: (strings: TemplateStringsArray) => {
    const texto = strings.join('?')
    if (texto.includes('FROM classroom_assignments a')) return Promise.resolve([{ id: 10, title: 'Fracciones', due_at: '2026-12-07T23:00:00Z' }])
    const fila = (member_id: number, user_id: string, joined_at: string, intentos = 0) => ({ member_id, user_id, display_name: user_id, is_verified: true, intentos, mejor: null, promedio: null, ultimo: null, joined_at })
    return Promise.resolve(texto.includes('m.joined_at') ? [fila(1, 'ana', '2026-12-01T00:00:00Z'), fila(2, 'beto', '2026-12-08T00:00:00Z'), fila(3, 'caro', '2026-12-08T00:00:00Z', 1), fila(4, 'irina', '2026-12-01T00:00:00Z')] : [])
  },
}))

import { GET } from './route'

describe('GET assignments/[assignmentId] (EQC8.2)', () => {
  it('marca solo a quien no entregó y llegó tarde, miembros e invitados', async () => {
    const { alumnos, invitados } = await (await GET(new Request('http://x'), { params: Promise.resolve({ id: '4', assignmentId: '10' }) })).json()
    expect(alumnos.map((a: { userId: string; entroDespues?: boolean }) => [a.userId, Boolean(a.entroDespues)])).toEqual([['ana', false], ['beto', true], ['caro', false]])
    expect(invitados).toEqual([{ id: 9, nombre: 'Camila' }, { id: 12, nombre: 'Dani', entroDespues: true }])
  })
})
