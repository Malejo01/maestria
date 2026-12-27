/** EQC6.2 · Al abrir la tarea, el servidor dice de quién es: es el `duenio` que después manda cada pedido. */
import { describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ sql: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => ({ id: 'guest_ana', isGuest: true }) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: async (filas: unknown[]) => filas }))
vi.mock('@/lib/pistas-en-tareas-server', () => ({ tieneLa063: async () => true }))

import { GET } from './route'

describe('GET /api/student/assignments/[id] · duenio', () => {
  it('viene el id de quien abre, sin otra consulta', async () => {
    m.sql.mockResolvedValue([{ id: 9, classroom_id: 1, classroom_status: 'open', max_attempts: null, questions: [], selected_topics: [], question_count: 0 }])
    const res = await GET(new Request('http://x'), { params: Promise.resolve({ id: '9' }) })
    expect((await res.json()).assignment.duenio).toBe('guest_ana')
    expect(m.sql).toHaveBeenCalledOnce()
  })
})
