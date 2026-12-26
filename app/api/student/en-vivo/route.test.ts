import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getViewer, abrirTareaParaCorregir, guardarLatido, tieneLa060, latidoPermitido } = vi.hoisted(() => ({
  getViewer: vi.fn(),
  abrirTareaParaCorregir: vi.fn(),
  guardarLatido: vi.fn(),
  tieneLa060: vi.fn(),
  latidoPermitido: vi.fn(),
}))
const db = vi.hoisted(() => ({ filas: [] as unknown[] }))
vi.mock('@/lib/db', () => ({ sql: async () => db.filas }))
vi.mock('@/lib/auth-session', () => ({ getViewer }))
vi.mock('@/lib/tarea-alumno-server', () => ({ abrirTareaParaCorregir }))
vi.mock('@/lib/en-vivo-server', () => ({ guardarLatido, tieneLa060, latidoPermitido }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { base } from '@/lib/pregunta-alumno.ejemplos'
import { POST } from './route'

const pregunta = { ...base, id: 'q1', type: 'multiple_choice', question: 'Elegí', options: ['A', 'B', 'C'], correctAnswer: 1 }
const pedir = (cuerpo: unknown) => POST(new Request('http://x', { method: 'POST', body: JSON.stringify(cuerpo) }))
const abre = { assignmentId: 7, questionId: 'q1', evento: 'abre' }

beforeEach(() => {
  vi.clearAllMocks()
  getViewer.mockResolvedValue({ id: 'ana' })
  tieneLa060.mockResolvedValue(true)
  latidoPermitido.mockReturnValue(true)
  abrirTareaParaCorregir.mockResolvedValue({ ok: true, preguntas: [pregunta], tipo: 'tarea', classroomId: 3, intentosUsados: 1 })
})

describe('POST /api/student/en-vivo (AO1)', () => {
  it('sin sesión: 401 y no guarda nada', async () => {
    getViewer.mockResolvedValue(null)
    expect((await pedir(abre)).status).toBe(401)
    expect(guardarLatido).not.toHaveBeenCalled()
  })

  it('guarda sólo SU latido, en el intento en curso, y no devuelve nada', async () => {
    const res = await pedir({ ...abre, userId: 'otra-persona' })
    expect(res.status).toBe(204)
    expect(await res.text()).toBe('')
    expect(guardarLatido).toHaveBeenCalledWith({ userId: 'ana', assignmentId: 7, intentoClave: 2, questionId: 'q1', evento: 'abre', respuesta: undefined })
    expect(abrirTareaParaCorregir).toHaveBeenCalledWith('ana', 7)
  })

  it('una tarea que no puede abrir (otro alumno, vencida, sin intentos): su status y nada guardado', async () => {
    abrirTareaParaCorregir.mockResolvedValue({ ok: false, status: 403, error: 'Este cuestionario es para otro alumno.' })
    expect((await pedir(abre)).status).toBe(403)
    expect(guardarLatido).not.toHaveBeenCalled()
  })

  it('una pregunta que no es de la tarea: 404', async () => {
    expect((await pedir({ ...abre, questionId: 'zzz' })).status).toBe(404)
    expect(guardarLatido).not.toHaveBeenCalled()
  })

  it('pedido mal armado: 400', async () => {
    expect((await pedir({ assignmentId: 'x', questionId: 'q1', evento: 'abre' })).status).toBe(400)
    expect((await pedir({ ...abre, evento: 'otra' })).status).toBe(400)
  })

  it('responde con la selección: la guarda; sin selección válida o vacía: 400', async () => {
    const ok = await pedir({ ...abre, evento: 'responde', seleccion: { type: 'multiple_choice', value: 2 } })
    expect(ok.status).toBe(204)
    expect(guardarLatido).toHaveBeenCalledWith(expect.objectContaining({ evento: 'responde', respuesta: { type: 'multiple_choice', value: 2 } }))
    guardarLatido.mockClear()
    expect((await pedir({ ...abre, evento: 'responde', seleccion: { type: 'multiple_choice', value: 9 } })).status).toBe(400)
    expect((await pedir({ ...abre, evento: 'responde', seleccion: { type: 'multiple_choice', value: null } })).status).toBe(400)
    expect(guardarLatido).not.toHaveBeenCalled()
  })

  it('guarda sólo la selección acotada, sin campos extra del cliente', async () => {
    await pedir({ ...abre, evento: 'responde', seleccion: { type: 'multiple_choice', value: 1, extra: 'x'.repeat(5000) } })
    expect(guardarLatido).toHaveBeenCalledWith(expect.objectContaining({ respuesta: { type: 'multiple_choice', value: 1 } }))
  })

  it('una respuesta de más de ~8 KB: 400 y no guarda', async () => {
    abrirTareaParaCorregir.mockResolvedValue({ ok: true, preguntas: [{ ...base, id: 'q1', type: 'essay', question: 'Escribí', rubrica: '' }], tipo: 'tarea', classroomId: 3, intentosUsados: 0 })
    const res = await pedir({ ...abre, evento: 'responde', seleccion: { type: 'essay', value: 'x'.repeat(9000) } })
    expect(res.status).toBe(400)
    expect(guardarLatido).not.toHaveBeenCalled()
  })

  it('límite de frecuencia: 429', async () => {
    latidoPermitido.mockReturnValue(false)
    expect((await pedir(abre)).status).toBe(429)
    expect(guardarLatido).not.toHaveBeenCalled()
  })

  it('sin la 060: 204 y no toca nada (la válvula)', async () => {
    tieneLa060.mockResolvedValue(false)
    expect((await pedir(abre)).status).toBe(204)
    expect(abrirTareaParaCorregir).not.toHaveBeenCalled()
    expect(guardarLatido).not.toHaveBeenCalled()
  })

  it('la respuesta nunca lleva la clave ni la pregunta completa', async () => {
    const res = await pedir({ ...abre, evento: 'responde', seleccion: { type: 'multiple_choice', value: 0 } })
    expect(await res.text()).toBe('')
  })
})

describe('EQC6.1 · el latido desde la pantalla de otra persona', () => {
  it('409 y no se anota a nombre de quien está ahora', async () => {
    expect((await pedir({ ...abre, duenio: 'beto' })).status).toBe(409)
    expect(guardarLatido).not.toHaveBeenCalled()
  })
  it('con el dueño de verdad, como siempre', async () => {
    expect((await pedir({ ...abre, duenio: 'ana' })).status).toBe(204)
  })
})

describe('EQC6.2 · el latido de quien cambió de id', () => {
  it('un invitado unido a quien pide se anota a nombre de quien es ahora', async () => {
    db.filas = [{ uno: 1 }]
    expect((await pedir({ ...abre, duenio: 'viejo' })).status).toBe(204)
    db.filas = []
    expect(guardarLatido.mock.calls[0][0].userId).toBe('ana')
  })
})
