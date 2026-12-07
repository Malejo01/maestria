import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getTeacherViewer, tieneLa061, guardarEnElBanco, verificarPregunta, verificadorApagado } = vi.hoisted(() => ({
  getTeacherViewer: vi.fn(),
  tieneLa061: vi.fn(),
  guardarEnElBanco: vi.fn(),
  verificarPregunta: vi.fn(),
  verificadorApagado: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer }))
vi.mock('@/lib/banco-guardadas-server', () => ({ tieneLa061, guardarEnElBanco }))
vi.mock('@/lib/verificar-pregunta', () => ({ verificarPregunta }))
vi.mock('@/lib/modelos-ia', () => ({ modeloPara: () => ({ modelo: {} }), idModeloPara: () => 'm', verificadorApagado }))
vi.mock('@/lib/ai-usage', () => ({ registrarLlamadaDeVerificador: vi.fn(async () => {}) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { POST } from './route'

const pedido = (cuerpo: unknown) => new Request('http://localhost/x', { method: 'POST', body: JSON.stringify(cuerpo) })
const vf = { type: 'true_false', question: 'El 2 es par.', explanation: '', correctAnswer: true, topic: 'Pares', topicName: 'Pares' }

beforeEach(() => {
  vi.clearAllMocks()
  getTeacherViewer.mockResolvedValue({ id: 'd1' })
  tieneLa061.mockResolvedValue(true)
  verificadorApagado.mockReturnValue(false)
  verificarPregunta.mockResolvedValue({ estado: 'ok' })
  guardarEnElBanco.mockResolvedValue({ ok: true, id: 1, yaEstaba: false })
})

describe('POST /api/teacher/banco/examen-viejo/aceptar (BB1)', () => {
  it('sólo docentes y con cuerpo válido', async () => {
    getTeacherViewer.mockResolvedValue(null)
    expect((await POST(pedido({ materiaId: 1, preguntas: [vf] }))).status).toBe(403)
    getTeacherViewer.mockResolvedValue({ id: 'd1' })
    expect((await POST(pedido({ materiaId: 1, preguntas: [] }))).status).toBe(400)
  })
  it('sin la 061, 503', async () => {
    tieneLa061.mockResolvedValue(false)
    expect((await POST(pedido({ materiaId: 1, preguntas: [vf] }))).status).toBe(503)
  })
  it('guarda en el banco del docente con la materia y devuelve el estado de cada una', async () => {
    verificarPregunta.mockResolvedValueOnce({ estado: 'mal', motivo: 'otra respuesta' })
    const res = await POST(pedido({ materiaId: 3, preguntas: [vf, { ...vf, question: 'El 3 es par.', correctAnswer: false }, { type: 'nada' }] }))
    const { resultados } = await res.json()
    expect(resultados[0]).toMatchObject({ estado: 'guardada', verificacion: 'mal', revisar: true })
    expect(resultados[1]).toMatchObject({ estado: 'guardada', verificacion: 'ok' })
    expect(resultados[2]).toEqual({ estado: 'invalida' })
    expect(guardarEnElBanco).toHaveBeenCalledTimes(2)
    expect(guardarEnElBanco).toHaveBeenCalledWith('d1', expect.objectContaining({ revisar: { motivo: 'verificador_dice_mal', detalle: 'otra respuesta' } }), { materiaId: 3 })
  })
  it('corta cuando se llega al tope de guardadas', async () => {
    guardarEnElBanco.mockResolvedValue({ ok: false, motivo: 'tope' })
    const { resultados } = await (await POST(pedido({ materiaId: 3, preguntas: [vf, { ...vf, question: 'otra' }] }))).json()
    expect(resultados).toEqual([{ estado: 'tope' }])
  })
})
