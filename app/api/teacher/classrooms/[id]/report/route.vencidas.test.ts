import { describe, expect, it, vi } from 'vitest'

/** EQC8.2 · La cuenta de la tarjeta es la de «Para hoy»: quien llegó después del vencimiento va aparte. */
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => ({ id: 'irina', email: 'i@x' })) }))
vi.mock('@/lib/classrooms-server', () => ({ getOwnedClassroom: vi.fn(async () => ({ id: 4, name: '3.º B', subject_name: 'Matemática', nivel: null, grado: null })) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/alumnos-docente-server', () => ({
  invitadosSinEntrarDelGrupo: vi.fn(async () => [{ id: 1, nombre: 'Camila', creadaEl: '2026-12-01T00:00:00Z' }, { id: 2, nombre: 'Dani', creadaEl: '2026-12-09T00:00:00Z' }]),
}))
vi.mock('@/lib/practica-extra-server', () => ({ practicasExtraDelGrupo: vi.fn(async () => new Map()) }))
vi.mock('@/lib/destinatarios-server', () => ({ tareasConLista: vi.fn(async () => []), conDestinatarios: vi.fn(async (filas: unknown[]) => filas) }))
vi.mock('@/lib/db', () => ({
  sql: (strings: TemplateStringsArray) => {
    const texto = strings.join('?')
    const miembro = (user_id: string, joined_at: string) => ({ member_id: 1, user_id, display_name: user_id, is_verified: true, attempt_count: 0, joined_at })
    if (texto.includes('AS tareas_hechas')) return Promise.resolve([miembro('ana', '2026-12-01T00:00:00Z'), miembro('beto', '2026-12-08T00:00:00Z'), miembro('caro', '2026-12-08T00:00:00Z'), miembro('dora', '2026-12-01T00:00:00Z'), miembro('irina', '2026-12-01T00:00:00Z')])
    if (texto.includes('AS submitted_count')) return Promise.resolve([{ id: 10, teacher_quiz_id: 1, title: 'T', question_count: 5, due_at: '2026-12-07T23:00:00Z', submitted_count: 3, attempt_count: 3, entregaron: ['caro', 'dora', 'irina'] }])
    return Promise.resolve([])
  },
}))

import { GET } from './route'

describe('report (EQC8.2)', () => {
  it('pendingCount no cuenta a quien llegó tarde, y los da aparte', async () => {
    const { assignments, summary } = await (await GET(new Request('http://x'), { params: Promise.resolve({ id: '4' }) })).json()
    // El encabezado del informe sigue contando a todos los que entraron, como el resto del informe.
    expect(summary.studentCount).toBe(5)
    // Faltan Ana y Camila; Beto y Dani llegaron después; Caro llegó después pero entregó.
    expect(assignments[0]).toMatchObject({ submittedCount: 2, pendingCount: 2, lateCount: 2, lateGuests: true })
  })
})
