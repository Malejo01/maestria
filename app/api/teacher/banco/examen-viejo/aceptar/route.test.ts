import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getTeacherViewer, tieneLa061, guardarEnElBanco, verificarPregunta, verificadorApagado, sqlMock, guardAiCall, guard } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  guardAiCall: vi.fn(),
  guard: { ok: true as const, finish: vi.fn(), fail: vi.fn() },
  getTeacherViewer: vi.fn(),
  tieneLa061: vi.fn(),
  guardarEnElBanco: vi.fn(),
  verificarPregunta: vi.fn(),
  verificadorApagado: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall }))
vi.mock('@/lib/banco-guardadas-server', () => ({ tieneLa061, guardarEnElBanco }))
vi.mock('@/lib/verificar-pregunta', () => ({ verificarPregunta, llamadaConModelo: () => vi.fn() }))
vi.mock('@/lib/modelos-ia', () => ({ modeloPara: () => ({ modelo: {} }), idModeloPara: () => 'm', verificadorApagado }))
vi.mock('@/lib/ai-usage', () => ({ registrarLlamadaDeVerificador: vi.fn(async () => {}) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { POST } from './route'

const pedido = (cuerpo: unknown) => new Request('http://localhost/x', { method: 'POST', body: JSON.stringify(cuerpo) })
const vf = { type: 'true_false', question: 'El 2 es par.', explanation: '', correctAnswer: true, topic: 'Pares', topicName: 'Pares' }

beforeEach(() => {
  vi.clearAllMocks()
  getTeacherViewer.mockResolvedValue({ id: 'd1' })
  sqlMock.mockResolvedValue([{ id: 3 }])
  guardAiCall.mockResolvedValue(guard)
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
    const res = await POST(pedido({ materiaId: 3, preguntas: [vf, { ...vf, question: 'El 3 es par.', correctAnswer: false }, { type: 'true_false', question: 'sin clave' }] }))
    const { resultados } = await res.json()
    expect(resultados[0]).toMatchObject({ estado: 'guardada', verificacion: 'mal', revisar: true })
    expect(resultados[1]).toMatchObject({ estado: 'guardada', verificacion: 'ok' })
    expect(resultados[2]).toEqual({ estado: 'invalida' })
    expect(guardarEnElBanco).toHaveBeenCalledTimes(2)
    expect(guardarEnElBanco).toHaveBeenCalledWith('d1', expect.objectContaining({ revisar: { motivo: 'verificador_dice_mal' } }), { materiaId: 3 })
  })
  it('LS10 · sin materia es 400 y no se guarda nada', async () => {
    expect((await POST(pedido({ preguntas: [vf] }))).status).toBe(400)
    expect(guardarEnElBanco).not.toHaveBeenCalled()
  })
  it('la materia de otro docente es 404 y no gasta cupo', async () => {
    sqlMock.mockResolvedValue([])
    expect((await POST(pedido({ materiaId: 3, preguntas: [vf] }))).status).toBe(404)
    expect(guardAiCall).not.toHaveBeenCalled()
    expect(guardarEnElBanco).not.toHaveBeenCalled()
  })
  it('usa su propio cupo; sin cupo, 429 y nada se verifica', async () => {
    await POST(pedido({ materiaId: 3, preguntas: [vf] }))
    expect(guardAiCall).toHaveBeenCalledWith(expect.objectContaining({ bucket: 'importar_banco', actor: 'docente' }))
    guardAiCall.mockResolvedValue({ ok: false, response: Response.json({ error: 'límite' }, { status: 429 }) })
    expect((await POST(pedido({ materiaId: 3, preguntas: [vf] }))).status).toBe(429)
    expect(verificarPregunta).toHaveBeenCalledTimes(1)
  })
  it('más de 20 preguntas o con una forma que no es de pregunta, 400', async () => {
    expect((await POST(pedido({ materiaId: 3, preguntas: Array.from({ length: 21 }, () => vf) }))).status).toBe(400)
    expect((await POST(pedido({ materiaId: 3, preguntas: [{ hola: 1 }] }))).status).toBe(400)
    expect((await POST(pedido({ materiaId: 3, preguntas: ['x'] }))).status).toBe(400)
  })
  it('corta cuando se llega al tope de guardadas', async () => {
    guardarEnElBanco.mockResolvedValue({ ok: false, motivo: 'tope' })
    const { resultados } = await (await POST(pedido({ materiaId: 3, preguntas: [vf, { ...vf, question: 'otra' }] }))).json()
    expect(resultados).toEqual([{ estado: 'tope' }])
  })
})
