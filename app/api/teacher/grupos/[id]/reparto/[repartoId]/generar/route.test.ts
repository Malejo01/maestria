import { beforeEach, describe, expect, it, vi } from 'vitest'

/** La generación está SIMULADA: ninguna de estas pruebas llama a la IA ni gasta. */
const m = vi.hoisted(() => ({
  getTeacherViewer: vi.fn(),
  guardAiCall: vi.fn(),
  generateQuiz: vi.fn(),
  bloqueoIndividual: vi.fn(),
  bloqueoParaGenerar: vi.fn(),
  validarCuestionario: vi.fn(),
  separarPorTemasPedidos: vi.fn(),
  grupoPropio: vi.fn(),
  leerReparto: vi.fn(),
  guardarPracticaParaAprobar: vi.fn(),
  parametrosDePractica: vi.fn(),
  reservarGeneracion: vi.fn(),
  liberarGeneracion: vi.fn(),
  fail: vi.fn(),
  finish: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: m.getTeacherViewer }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall: m.guardAiCall }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/planes-server', () => ({ bloqueoIndividual: m.bloqueoIndividual, bloqueoParaGenerar: m.bloqueoParaGenerar }))
vi.mock('@/lib/quiz-generation', () => ({ generateQuiz: m.generateQuiz }))
vi.mock('@/lib/diagnostico', () => ({ validarCuestionario: m.validarCuestionario }))
vi.mock('@/lib/diagnostico-resultados', () => ({ separarPorTemasPedidos: m.separarPorTemasPedidos }))
vi.mock('@/lib/diagnostico-grupo-server', () => ({ grupoPropio: m.grupoPropio }))
vi.mock('@/lib/reparto-practica-server', () => ({
  guardarPracticaParaAprobar: m.guardarPracticaParaAprobar,
  leerReparto: m.leerReparto,
  parametrosDePractica: m.parametrosDePractica,
  reservarGeneracion: m.reservarGeneracion,
  liberarGeneracion: m.liberarGeneracion,
}))

import { NextResponse } from 'next/server'
import { PROGRAMA_PENDIENTE, REPARTO } from '@/lib/textos'
import { POST } from './route'

const PLAN = { unidadId: 'u1', titulo: 'Unidad I', temas: [{ id: 't1', nombre: 'Tema 1', preguntas: 5 }], total: 5 }
const reparto = (extra: Record<string, unknown> = {}) => ({
  id: 41,
  classroomId: 3,
  deshechoEl: null,
  practicas: [{ id: 8, teacherQuizId: null, plan: PLAN, userIds: ['ana'] }],
  ...extra,
})
const generar = (cuerpo: unknown = { practicaId: 8 }, repartoId = '41') =>
  POST(new Request('http://x', { method: 'POST', body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) }), {
    params: Promise.resolve({ id: '3', repartoId }),
  })

beforeEach(() => {
  vi.clearAllMocks()
  m.getTeacherViewer.mockResolvedValue({ id: 'docente-a', email: 'a@example.com' })
  m.leerReparto.mockResolvedValue(reparto())
  m.bloqueoIndividual.mockResolvedValue(null)
  m.bloqueoParaGenerar.mockResolvedValue(null)
  m.grupoPropio.mockResolvedValue({ materia: 'Física', unidades: [{ id: 'u1' }], nivel: 'Secundario' })
  m.validarCuestionario.mockReturnValue(PLAN)
  m.guardAiCall.mockResolvedValue({ ok: true, fail: m.fail, finish: m.finish })
  m.parametrosDePractica.mockResolvedValue({})
  m.generateQuiz.mockResolvedValue({ ok: true, questions: [{ id: 'q1' }, { id: 'q2' }] })
  m.separarPorTemasPedidos.mockReturnValue({ dentro: [{ id: 'q1' }, { id: 'q2' }], fuera: [] })
  m.guardarPracticaParaAprobar.mockResolvedValue(77)
  m.reservarGeneracion.mockResolvedValue(true)
  m.liberarGeneracion.mockResolvedValue(undefined)
})

describe('POST …/reparto/[repartoId]/generar', () => {
  it('sin docente: 403', async () => {
    m.getTeacherViewer.mockResolvedValue(null)
    expect((await generar()).status).toBe(403)
    expect(m.generateQuiz).not.toHaveBeenCalled()
  })

  it.each([[{}], [{ practicaId: 'x' }], [{ practicaId: 0 }], ['no es json']])('pedido inválido %j: 400', async (c) => {
    expect((await generar(c)).status).toBe(400)
    expect(m.generateQuiz).not.toHaveBeenCalled()
  })

  it('reparto de otro docente, de otro grupo o ya deshecho: 404 sin generar', async () => {
    m.leerReparto.mockResolvedValue(null)
    expect((await generar()).status).toBe(404)
    expect(m.leerReparto).toHaveBeenCalledWith('docente-a', 41)
    m.leerReparto.mockResolvedValue(reparto({ classroomId: 99 }))
    expect((await generar()).status).toBe(404)
    m.leerReparto.mockResolvedValue(reparto({ deshechoEl: '2026-11-29T10:00:00Z' }))
    expect((await generar()).status).toBe(404)
    expect(m.generateQuiz).not.toHaveBeenCalled()
  })

  it('práctica que no es de este reparto: 404', async () => {
    expect((await generar({ practicaId: 999 })).status).toBe(404)
    expect(m.generateQuiz).not.toHaveBeenCalled()
  })

  it('ya generada: devuelve el cuestionario y NO vuelve a gastar', async () => {
    m.leerReparto.mockResolvedValue(reparto({ practicas: [{ id: 8, teacherQuizId: 55, plan: PLAN, userIds: ['ana'] }] }))
    const cuerpo = await (await generar()).json()
    expect(cuerpo).toEqual({ quizId: 55, yaGenerada: true })
    expect(m.guardAiCall).not.toHaveBeenCalled()
    expect(m.generateQuiz).not.toHaveBeenCalled()
    expect(m.reservarGeneracion).not.toHaveBeenCalled()
  })

  it('LS424: la generación recibe un plazo global de ~110 s (maxDuration 120)', async () => {
    await generar()
    const opciones = m.generateQuiz.mock.calls[0][3] as { plazoMs: number }
    expect(opciones.plazoMs).toBeGreaterThan(100_000)
    expect(opciones.plazoMs).toBeLessThanOrEqual(110_000)
  })

  it('plan Aula: 402 antes de gastar nada', async () => {
    m.bloqueoIndividual.mockResolvedValue(NextResponse.json({ error: 'solo_particular' }, { status: 402 }))
    expect((await generar()).status).toBe(402)
    expect(m.guardAiCall).not.toHaveBeenCalled()
    expect(m.generateQuiz).not.toHaveBeenCalled()
  })

  it('materia sin programa: 400 con el texto, sin plan ni IA', async () => {
    m.grupoPropio.mockResolvedValue({ materia: 'Física', unidades: [], nivel: 'Secundario' })
    const res = await generar()
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe(PROGRAMA_PENDIENTE.bloqueo.generar('Física'))
    expect(m.bloqueoParaGenerar).not.toHaveBeenCalled()
    expect(m.generateQuiz).not.toHaveBeenCalled()
  })

  it('el plan guardado ya no corresponde al programa: 400 sin IA', async () => {
    m.validarCuestionario.mockReturnValue(null)
    const res = await generar()
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe(REPARTO.errores.noCorresponde)
    expect(m.generateQuiz).not.toHaveBeenCalled()
  })

  it('tope de cuestionarios del plan: la respuesta del bloqueo, sin IA', async () => {
    m.bloqueoParaGenerar.mockResolvedValue(NextResponse.json({ error: 'tope' }, { status: 402 }))
    expect((await generar()).status).toBe(402)
    expect(m.generateQuiz).not.toHaveBeenCalled()
  })

  it('el guard de IA corta: devuelve su respuesta y SUELTA la reserva', async () => {
    m.guardAiCall.mockResolvedValue({ ok: false, response: NextResponse.json({ error: 'limite' }, { status: 429 }) })
    expect((await generar()).status).toBe(429)
    expect(m.generateQuiz).not.toHaveBeenCalled()
    expect(m.liberarGeneracion).toHaveBeenCalledWith(8)
  })

  it('RESERVA PERDIDA (otro pedido la está armando): 409 con su texto, sin gastar ni guardar ni soltar la ajena', async () => {
    m.reservarGeneracion.mockResolvedValue(false)
    const res = await generar()
    expect(res.status).toBe(409)
    expect((await res.json()).error).toBe(REPARTO.errores.yaSeEstaArmando)
    expect(m.guardAiCall).not.toHaveBeenCalled()
    expect(m.generateQuiz).not.toHaveBeenCalled()
    expect(m.guardarPracticaParaAprobar).not.toHaveBeenCalled()
    expect(m.liberarGeneracion).not.toHaveBeenCalled()
  })

  it('RESERVA GANADA: reserva ANTES de gastar y no la suelta si todo sale bien (la deja guardarPracticaParaAprobar)', async () => {
    const orden: string[] = []
    m.reservarGeneracion.mockImplementation(async () => (orden.push('reservar'), true))
    m.guardAiCall.mockImplementation(async () => (orden.push('guard'), { ok: true, fail: m.fail, finish: m.finish }))
    expect((await generar()).status).toBe(200)
    expect(orden).toEqual(['reservar', 'guard'])
    expect(m.reservarGeneracion).toHaveBeenCalledWith(8)
    expect(m.liberarGeneracion).not.toHaveBeenCalled()
  })

  it('dos pedidos a la vez: uno gasta y el otro recibe 409', async () => {
    let reservadas = 0
    m.reservarGeneracion.mockImplementation(async () => ++reservadas === 1)
    const [a, b] = await Promise.all([generar(), generar()])
    expect([a.status, b.status].sort()).toEqual([200, 409])
    expect(m.generateQuiz).toHaveBeenCalledTimes(1)
  })

  it('todo bien: genera UNA vez (simulada), la guarda para aprobar y devuelve el id', async () => {
    const res = await generar()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ quizId: 77, preguntas: 2, descartadas: 0 })
    expect(m.generateQuiz).toHaveBeenCalledTimes(1)
    expect(m.finish).toHaveBeenCalledTimes(1)
    expect(m.guardarPracticaParaAprobar).toHaveBeenCalledWith(expect.objectContaining({ teacherId: 'docente-a', practicaId: 8, plan: PLAN }))
  })

  it('descarta las preguntas de temas que no se pidieron y lo informa', async () => {
    m.separarPorTemasPedidos.mockReturnValue({ dentro: [{ id: 'q1' }], fuera: [{ id: 'q2' }] })
    expect(await (await generar()).json()).toMatchObject({ preguntas: 1, descartadas: 1 })
  })

  it('la IA no devuelve preguntas (o ninguna de los temas pedidos): 409 y nada guardado', async () => {
    m.generateQuiz.mockResolvedValue({ ok: true, questions: [] })
    expect((await generar()).status).toBe(409)
    m.generateQuiz.mockResolvedValue({ ok: false, message: 'falló' })
    expect((await generar()).status).toBe(409)
    m.generateQuiz.mockResolvedValue({ ok: true, questions: [{ id: 'q1' }] })
    m.separarPorTemasPedidos.mockReturnValue({ dentro: [], fuera: [{ id: 'q1' }] })
    expect((await generar()).status).toBe(409)
    expect(m.guardarPracticaParaAprobar).not.toHaveBeenCalled()
    expect(m.liberarGeneracion).toHaveBeenCalledTimes(3)
  })

  it('un error al generar: 502 y marca la falla del guard (no cobra)', async () => {
    m.generateQuiz.mockRejectedValue(new Error('boom'))
    expect((await generar()).status).toBe(502)
    expect(m.fail).toHaveBeenCalledTimes(1)
    expect(m.guardarPracticaParaAprobar).not.toHaveBeenCalled()
    expect(m.liberarGeneracion).toHaveBeenCalledWith(8)
  })

  it('un error al guardar (otro pedido ya la había llenado): 502 y suelta la reserva', async () => {
    m.guardarPracticaParaAprobar.mockRejectedValue(new Error('Esa práctica ya se armó en otro pedido'))
    expect((await generar()).status).toBe(502)
    expect(m.liberarGeneracion).toHaveBeenCalledWith(8)
  })
})
