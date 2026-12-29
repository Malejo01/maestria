import { beforeEach, describe, expect, it, vi } from 'vitest'

/** C612 · Una reserva de práctica extra arma preguntas una sola vez. */
const { generateQuiz, guardAiCall, finish, fail, paramsDePracticaExtra, liberar, marcar } = vi.hoisted(() => ({
  generateQuiz: vi.fn(), guardAiCall: vi.fn(), finish: vi.fn(), fail: vi.fn(), paramsDePracticaExtra: vi.fn(), liberar: vi.fn(), marcar: vi.fn(),
}))
vi.mock('@/lib/db', () => ({ sql: vi.fn(async () => []) }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => ({ id: 'ana', role: 'DOCENTE', isGuest: false }) }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/valoraciones-server', () => ({ preguntasAEvitar: async () => [], materiaVisibleParaElViewer: async () => false }))
vi.mock('@/lib/practica-extra-server', () => ({ paramsDePracticaExtra, liberarPracticaExtra: liberar, marcarPracticaExtraGenerada: marcar }))
vi.mock('@/lib/quiz-generation', async (original) => ({ ...(await original<typeof import('@/lib/quiz-generation')>()), generateQuiz }))

import { POST } from './route'
import { PRACTICA_EXTRA as T } from '@/lib/textos'

const pedir = () => POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ practicaExtraId: 31 }) }))

beforeEach(() => {
  vi.clearAllMocks()
  liberar.mockResolvedValue(undefined)
  marcar.mockResolvedValue(true)
  guardAiCall.mockResolvedValue({ ok: true, finish, fail })
  generateQuiz.mockResolvedValue({ ok: true, questions: [{ id: 'q1' }] })
  paramsDePracticaExtra.mockResolvedValue({ params: { teacherProgramId: 7, topics: [], nivel: 'Superior' }, docente: { id: 'doc', email: null }, classroomId: 4 })
})

describe('C612', () => {
  it('se marca antes de gastar', async () => {
    expect((await pedir()).status).toBe(200)
    expect(marcar).toHaveBeenCalledWith('ana', 31)
    expect(marcar.mock.invocationCallOrder[0]).toBeLessThan(guardAiCall.mock.invocationCallOrder[0])
    expect(liberar).not.toHaveBeenCalled()
  })

  it('ya usada: 409 con su texto, sin guard, sin modelo y sin borrar la reserva', async () => {
    marcar.mockResolvedValue(false)
    const res = await pedir()
    expect(res.status).toBe(409)
    expect((await res.json()).error).toBe(T.yaGenerada)
    expect(guardAiCall).not.toHaveBeenCalled()
    expect(generateQuiz).not.toHaveBeenCalled()
    expect(liberar).not.toHaveBeenCalled()
  })

  it('dos pedidos a la vez: genera uno solo', async () => {
    marcar.mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    const respuestas = await Promise.all([pedir(), pedir()])
    expect(respuestas.map((r) => r.status).sort()).toEqual([200, 409])
    expect(generateQuiz).toHaveBeenCalledTimes(1)
  })

  it('si falló sin gastar, se libera como antes', async () => {
    generateQuiz.mockRejectedValue(new Error('boom'))
    expect((await pedir()).status).toBe(502)
    expect(liberar).toHaveBeenCalledWith('ana', 31)
  })

  it('si no se puede marcar, no se gasta', async () => {
    marcar.mockRejectedValue(new Error('caída'))
    const res = await pedir()
    expect(res.status).toBe(502)
    expect(generateQuiz).not.toHaveBeenCalled()
  })
})
