import { beforeEach, describe, expect, it, vi } from 'vitest'
import { POST } from './route'
import { ERRORES_API } from '@/lib/textos'

/**
 * LS479b · Un resultado que quedó pendiente en un dispositivo lleva el id de su dueño (`duenio`). Si lo manda otra cuenta (entró
 * otra persona en la misma compu), el servidor responde 409 y no guarda nada. Sin `duenio` (el pedido normal) todo sigue igual.
 */
const ejecutadas: string[] = []
let unido = false
vi.mock('@/lib/db', () => {
  const sql = Object.assign(
    (strings: TemplateStringsArray) => {
      const texto = strings.join('?').replace(/\s+/g, ' ').trim()
      return {
        consulta: { texto, valores: [] },
        then(ok: (v: unknown) => unknown, mal: (e: unknown) => unknown) {
          ejecutadas.push(texto)
          return Promise.resolve(texto.includes('nextval') ? [{ id: 9 }] : texto.startsWith('SELECT id FROM users WHERE id') ? [{ id: 'u' }] : unido && texto.includes('claimed_by_user_id = ?') ? [{ uno: 1 }] : []).then(ok, mal)
        },
      }
    },
    { transaction: vi.fn(async (c: { consulta: { texto: string } }[]) => (c.forEach((x) => ejecutadas.push(x.consulta.texto)), [])) },
  )
  return { sql }
})
vi.mock('@/lib/mail-practico-server', () => ({ avisarQuePractico: vi.fn(async () => null) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({
  getViewer: vi.fn().mockResolvedValue({ id: 'bruno', role: 'ALUMNO', isGuest: false, displayName: 'Bruno', email: null }),
}))

const cuerpo = {
  subject: 'Matemática',
  mode: 'practico',
  topics: [{ id: 't1', name: 'Inecuaciones' }],
  totalQuestions: 1,
  correctAnswers: 1,
  ungradedAnswers: 0,
  score: 10,
  answers: [{ type: 'true_false', questionId: 'q1', questionText: 'x', isCorrect: true, selectedAnswer: true, correctAnswer: true, topic: 't1', topicName: 'Inecuaciones', explanation: '' }],
}
const pedido = (extra: Record<string, unknown>) =>
  new Request('http://localhost/api/quiz/save-result', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...cuerpo, ...extra }) })

beforeEach(() => {
  ejecutadas.length = 0
  unido = false
})

describe('save-result · LS479b · el pendiente es de su dueño', () => {
  it('con un `duenio` que no es quien manda: 409, con su código y su texto, y cero INSERT', async () => {
    const res = await POST(pedido({ duenio: 'ana' }))
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: ERRORES_API.resultadoDeOtraCuenta, codigo: 'resultado_de_otra_cuenta' })
    expect(ejecutadas.some((t) => /INSERT/i.test(t))).toBe(false)
    // EQC6.2: lo único que consulta es si ese invitado quedó unido a quien manda.
    expect(ejecutadas).toHaveLength(1)
    expect(ejecutadas[0]).toContain('claimed_by_user_id')
  })

  it('con un `duenio` que coincide guarda como siempre', async () => {
    const res = await POST(pedido({ duenio: 'bruno' }))
    expect(res.status).toBe(200)
  })

  it('sin `duenio` (el pedido en vivo) guarda como siempre', async () => {
    const res = await POST(pedido({}))
    expect(res.status).toBe(200)
  })
})

describe('save-result · EQC6.2 · quien cambió de id', () => {
  it('el resultado de un invitado que quedó unido a quien manda se guarda', async () => {
    unido = true
    expect((await POST(pedido({ duenio: 'ana' }))).status).toBe(200)
  })
})
