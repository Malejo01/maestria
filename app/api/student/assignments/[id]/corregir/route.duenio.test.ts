/** EQC6.1 · Una pestaña vieja de otra persona no fija su selección en el intento de quien está ahora. Sin IA ni base. */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const m = vi.hoisted(() => ({ sql: vi.fn(), abrir: vi.fn(), fijar: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => ({ id: 'beto', isGuest: true }) }))
vi.mock('@/lib/tarea-alumno-server', () => ({ abrirTareaParaCorregir: m.abrir }))
vi.mock('@/lib/respuestas-reveladas-server', () => ({ tieneLa057: async () => true, leerRevelada: async () => null, fijarRevelada: m.fijar, guardarFeedback: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { POST } from './route'
import { CODIGO_DE_OTRA_CUENTA } from '@/lib/resultado-del-cliente'
import { ERRORES_API } from '@/lib/textos'

const pregunta = { id: 'q1', type: 'true_false', topic: 't', topicName: 'T', question: '¿Sí?', explanation: 'x', correctAnswer: true }

const corregir = (duenio?: string) =>
  POST(
    new Request('http://x', { method: 'POST', body: JSON.stringify({ questionId: 'q1', seleccion: { type: 'true_false', value: true }, duenio }) }),
    { params: Promise.resolve({ id: '5' }) },
  )

beforeEach(() => {
  vi.clearAllMocks()
  m.sql.mockResolvedValue([])
  m.abrir.mockResolvedValue({ ok: true, preguntas: [pregunta], tipo: 'tarea', classroomId: 1, intentosUsados: 0 })
  m.fijar.mockImplementation(async (...a: unknown[]) => a[4])
})

describe('POST /corregir · de quién es el cuestionario (EQC6.1)', () => {
  it('si es de otra persona: 409 con su código, sin abrir la tarea ni fijar nada', async () => {
    const res = await corregir('ana')
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: ERRORES_API.entroOtraPersona, codigo: CODIGO_DE_OTRA_CUENTA })
    expect(m.abrir).not.toHaveBeenCalled()
    expect(m.fijar).not.toHaveBeenCalled()
  })

  it.each(['beto', undefined])('el propio, o un cliente viejo que no lo manda (%s): se corrige y se fija', async (duenio) => {
    const res = await corregir(duenio)
    expect(res.status).toBe(200)
    expect(m.fijar).toHaveBeenCalledOnce()
  })
})

describe('POST /corregir · quien cambió de id (EQC6.2)', () => {
  it('un invitado que quedó unido a quien pide (se juntaron, o entró con Google): se corrige', async () => {
    m.sql.mockResolvedValue([{ uno: 1 }])
    expect((await corregir('ana')).status).toBe(200)
  })
})
