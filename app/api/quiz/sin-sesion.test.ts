import { describe, expect, it, vi } from 'vitest'
import { esRespuestaDeSesionVencida } from '@/lib/sesion-vencida'
import { POST as corregir } from '@/app/api/student/assignments/[id]/corregir/route'
import { POST as explicar } from '@/app/api/explain-error/route'
import { POST as corta } from './grade-short-answer/route'
import { POST as pista } from './pista/route'
import { POST as revancha } from './revancha/route'

/** EQD4.4 · Las rutas públicas de la pantalla del alumno, sin nadie: dicen «sesión vencida», como el proxy en las privadas. */
vi.mock('@/lib/db', () => ({ sql: vi.fn(async () => []) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn(), captureAiSchemaFailure: vi.fn(), captureAiBudgetCutoff: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer: vi.fn(async () => null), getSession: vi.fn(async () => null) }))

const pedido = (cuerpo: unknown) => new Request('http://localhost/x', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
const pregunta = { id: 'q1', type: 'multiple_choice', question: '¿2 + 2?', options: ['3', '4'], correctAnswer: 1, explanation: 'Suma.' }

describe('EQD4.4 · sin sesión', () => {
  it.each([
    ['corregir', () => corregir(pedido({ questionId: 'q1' }), { params: Promise.resolve({ id: '9' }) })],
    ['pista en una tarea', () => pista(pedido({ question: pregunta, contexto: { assignmentId: 9 } }))],
    ['pista suelta', () => pista(pedido({ question: pregunta, contexto: {} }))],
    ['respuesta corta', () => corta(pedido({ question: '¿Capital?', acceptedAnswers: ['Salta'], studentAnswer: 'Jujuy' }))],
    ['explicar', () => explicar(pedido({ question: '¿2 + 2?', questionType: 'multiple_choice', selectedText: '3', correctText: '4', topic: 'Sumas' }))],
    ['revancha', () => revancha(pedido({ question: '¿2 + 2?', options: ['3', '4'], topic: 't1', topicName: 'Sumas', subject: 'Matemática' }))],
  ])('%s', async (_n, llamar) => {
    const res = await llamar()
    expect(res.status).toBe(401)
    expect(await esRespuestaDeSesionVencida(res)).toBe(true)
  })
})
