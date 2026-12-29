import { beforeEach, describe, expect, it, vi } from 'vitest'

/** EQE2.2 · Una sesión que quedó abierta después de borrar la cuenta no puede usar la IA: no habría tope ni gasto anotado. */
const m = vi.hoisted(() => ({ codigo: '23503' }))
vi.mock('@/lib/db', () => ({
  sql: async (partes: TemplateStringsArray) => {
    const t = partes.join('?')
    if (t.includes('INSERT INTO ai_usage_log')) throw Object.assign(new Error('fallo'), { code: m.codigo })
    if (t.includes('SUM(estimated_cost_usd)')) return [{ spent: 0, guest_spent: 0 }]
    return []
  },
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => ({ id: 'borrada', email: 'a@example.com', name: 'A', isGuest: false, role: 'ALUMNO' }) }))
vi.mock('@/lib/observability', () => ({ captureAiBudgetCutoff: vi.fn(), captureAiWarning: vi.fn(), captureRouteFailure: vi.fn(), avisarMitadDelTopeDeInvitados: vi.fn() }))

import { guardAiCall } from './ai-guard'

describe('guardAiCall con la cuenta borrada', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  it('sin la persona en la base, corta con sesión vencida', async () => {
    m.codigo = '23503'
    const r = await guardAiCall({ bucket: 'quiz_generation', actor: 'alumno' })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.response.status).toBe(401)
  })
  it('si lo que falla es otra cosa, sigue sin registro como siempre', async () => {
    m.codigo = '08006'
    expect((await guardAiCall({ bucket: 'quiz_generation', actor: 'alumno' })).ok).toBe(true)
  })
})
