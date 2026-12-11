/**
 * LS246b · Si el armado del pedido lanza después de abrir el guard (por ejemplo `modeloPara` con un uso de Claude
 * sin clave), la fila de uso se marca como fallida: antes quedaba `pending`. El error sigue su curso como siempre.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { guardAiCall } from '@/lib/ai-guard'
import { POST } from './route'

vi.mock('ai', () => ({ generateText: vi.fn(), streamText: vi.fn() }))
vi.mock('@/lib/ai-guard', () => ({
  guardAiCall: vi.fn(),
  cerrarComoFallida: async (g: { fail: () => Promise<void> }) => {
    try {
      await g.fail()
    } catch {}
  },
}))
vi.mock('@/lib/auth-session', () => ({ getSession: vi.fn(async () => null) }))
vi.mock('@/lib/modelos-ia', () => ({
  modeloPara: vi.fn(() => {
    throw new Error('sin clave de Claude')
  }),
}))

const fail = vi.fn()
const finish = vi.fn()

function pedido(encabezados: Record<string, string> = {}) {
  return new Request('http://localhost/api/explain-error', {
    method: 'POST',
    headers: encabezados,
    body: JSON.stringify({ question: '¿Qué tiempo es?', questionType: 'multiple_choice', selectedText: 'Futuro', correctText: 'Pasado', topic: 'El verbo', subject: 'Lengua' }),
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(guardAiCall).mockResolvedValue({ ok: true, viewer: { id: 'u1', isGuest: false } as never, actor: 'alumno', finish, fail, alRespaldo: undefined } as never)
})

describe('/api/explain-error · LS246b', () => {
  it('si modeloPara lanza, la fila de uso se marca como fallida y el error sigue su curso', async () => {
    await expect(POST(pedido())).rejects.toThrow('sin clave de Claude')
    expect(fail).toHaveBeenCalledTimes(1)
    expect(finish).not.toHaveBeenCalled()
  })

  it('también con streaming', async () => {
    await expect(POST(pedido({ Accept: 'text/plain' }))).rejects.toThrow('sin clave de Claude')
    expect(fail).toHaveBeenCalledTimes(1)
  })
})
