/**
 * CH4 · La ruta de «corregir» de las tareas devuelve el mensaje de cada vía local: `repite` y `varias`
 * son incorrectas por motivos distintos y no se confunden. Sin IA (la corrección local resuelve antes).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { CORRECCION_CORTA } from '@/lib/textos'
import type { Question } from '@/lib/types'

const m = vi.hoisted(() => ({ getViewer: vi.fn(), abrirTareaParaCorregir: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer: m.getViewer }))
vi.mock('@/lib/tarea-alumno-server', () => ({ abrirTareaParaCorregir: m.abrirTareaParaCorregir }))
vi.mock('@/lib/respuestas-reveladas-server', () => ({
  tieneLa057: async () => false,
  leerRevelada: vi.fn(),
  fijarRevelada: vi.fn(),
  guardarFeedback: vi.fn(),
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/app/api/quiz/grade-short-answer/route', () => ({ POST: vi.fn(async () => { throw new Error('no debería llamar a la IA') }) }))

import { POST } from './route'

const pregunta = (id: string, question: string, aceptadas: string[]): Question =>
  ({ id, type: 'short_answer', topic: 't', topicName: 'T', question, explanation: 'x', acceptedAnswers: aceptadas }) as Question

const PREGUNTAS = [
  pregunta('rio', '¿Qué río separa Argentina de Uruguay y desemboca en el mar?', ['Río de la Plata']),
  pregunta('clase', '¿Qué clase de palabra es «correr»?', ['verbo']),
  pregunta('exacta', '¿Qué clase de palabra es «correr»?', ['verbo']),
]

async function corregir(questionId: string, texto: string) {
  const res = await POST(
    new Request('http://localhost/api/student/assignments/5/corregir', { method: 'POST', body: JSON.stringify({ questionId, seleccion: { type: 'short_answer', value: texto } }) }),
    { params: Promise.resolve({ id: '5' }) },
  )
  return { status: res.status, cuerpo: (await res.json()) as { isCorrect: boolean; feedback?: string } }
}

beforeEach(() => {
  vi.clearAllMocks()
  m.getViewer.mockResolvedValue({ id: 'u1', isGuest: false })
  m.abrirTareaParaCorregir.mockResolvedValue({ ok: true, tipo: 'tarea', preguntas: PREGUNTAS, intentosUsados: 0 })
})

describe('POST /corregir · devolución de la corrección local (CH4)', () => {
  it('varias respuestas pegadas: incorrecta y «Escribiste varias respuestas»', async () => {
    const r = await corregir('rio', 'Paraná, Uruguay, Río de la Plata')
    expect(r.status).toBe(200)
    expect(r.cuerpo.isCorrect).toBe(false)
    expect(r.cuerpo.feedback).toBe(CORRECCION_CORTA.variasRespuestas)
  })

  it('repetir la pregunta: incorrecta y «Repetiste la pregunta» (no se confunde con varias)', async () => {
    const r = await corregir('clase', 'qué clase de palabra es correr')
    expect(r.cuerpo.isCorrect).toBe(false)
    expect(r.cuerpo.feedback).toBe(CORRECCION_CORTA.repiteLaPregunta)
  })

  it('la respuesta exacta sigue siendo correcta', async () => {
    const r = await corregir('exacta', 'Verbo')
    expect(r.cuerpo).toMatchObject({ isCorrect: true, feedback: CORRECCION_CORTA.correcto })
  })
})
