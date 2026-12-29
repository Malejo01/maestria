import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ docente: { id: 'doc' } as { id: string } | null, haySesion: true, marcar: vi.fn(), rendida: vi.fn() }))
vi.mock('@/lib/docente-de-quizzes', () => ({ leerDocente: async () => ({ teacher: m.docente, haySesion: m.haySesion }) }))
vi.mock('@/lib/no-contar-server', () => ({ marcarNoContar: m.marcar, fueRendida: m.rendida }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { GET, POST } from './route'

const params = { params: Promise.resolve({ id: '5' }) }
const pedir = (cuerpo: unknown) => POST(new Request('http://x', { method: 'POST', body: JSON.stringify(cuerpo) }), params)

beforeEach(() => {
  m.docente = { id: 'doc' }
  m.haySesion = true
  m.marcar.mockReset().mockResolvedValue({ ok: true, questions: [], recalculo: { notas: 1 } })
  m.rendida.mockReset().mockResolvedValue(true)
})

describe('/api/teacher/quizzes/[id]/no-contar', () => {
  it('sin sesión 401 y sin ser docente 403, sin tocar nada', async () => {
    m.docente = null
    expect((await pedir({ preguntaId: 'q1', noContar: true })).status).toBe(403)
    m.haySesion = false
    expect((await pedir({ preguntaId: 'q1', noContar: true })).status).toBe(401)
    expect(m.marcar).not.toHaveBeenCalled()
  })

  it('GET dice si la tarea fue rendida', async () => {
    await expect((await GET(new Request('http://x'), params)).json()).resolves.toEqual({ rendida: true })
    expect(m.rendida).toHaveBeenCalledWith('doc', 5)
  })

  it('POST marca con la docente y devuelve cuántas notas cambiaron', async () => {
    const r = await pedir({ preguntaId: 'q1', noContar: true })
    expect(m.marcar).toHaveBeenCalledWith('doc', 5, 'q1', true)
    await expect(r.json()).resolves.toEqual({ questions: [], recalculo: { notas: 1 } })
  })

  it('un cuerpo incompleto es 400', async () => {
    expect((await pedir({ preguntaId: 'q1' })).status).toBe(400)
    expect(m.marcar).not.toHaveBeenCalled()
  })

  it.each([
    ['ninguna-contaria', 400],
    ['no-encontrada', 404],
    ['cambio', 409],
  ])('%s: %i', async (motivo, estado) => {
    m.marcar.mockResolvedValue({ ok: false, motivo })
    expect((await pedir({ preguntaId: 'q1', noContar: true })).status).toBe(estado)
  })
})
