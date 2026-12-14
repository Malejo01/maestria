import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  getTeacherViewer: vi.fn(),
  guardAiCall: vi.fn(),
  bloqueoParaGenerar: vi.fn(),
  generateQuiz: vi.fn(),
  validarCuestionario: vi.fn(),
  leerDiagnostico: vi.fn(),
  grupoDelDiagnostico: vi.fn(),
  guardarParaAprobar: vi.fn(),
  guardarYAsignar: vi.fn(),
  separarPorTemasPedidos: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: m.getTeacherViewer }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall: m.guardAiCall }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaGenerar: m.bloqueoParaGenerar }))
vi.mock('@/lib/quiz-generation', async (importar) => ({ ...(await importar<typeof import('@/lib/quiz-generation')>()), generateQuiz: m.generateQuiz }))
vi.mock('@/lib/diagnostico', () => ({ validarCuestionario: m.validarCuestionario }))
vi.mock('@/lib/diagnostico-resultados', () => ({ separarPorTemasPedidos: m.separarPorTemasPedidos }))
vi.mock('@/lib/diagnostico-server', () => ({
  grupoDelDiagnostico: m.grupoDelDiagnostico,
  guardarParaAprobar: m.guardarParaAprobar,
  guardarYAsignar: m.guardarYAsignar,
  leerDiagnostico: m.leerDiagnostico,
  parametrosDeGeneracion: vi.fn(async () => ({})),
}))

import { GENERACION_FALLO, PROGRAMA_PENDIENTE, ERRORES_API } from '@/lib/textos'
import { ErrorTopeDeSalida } from '@/lib/quiz-generation'
import { POST } from './route'

const pedido = { unidadId: null, temas: [{ id: 't1', preguntas: 3 }] }
const pedir = () =>
  POST(new Request('http://x', { method: 'POST', body: JSON.stringify(pedido) }), { params: Promise.resolve({ id: '12' }) })

beforeEach(() => {
  vi.clearAllMocks()
  m.getTeacherViewer.mockResolvedValue({ id: 'docente', email: 'd@example.com' })
  m.leerDiagnostico.mockResolvedValue({ id: 12, modo: 'integral' })
  m.grupoDelDiagnostico.mockResolvedValue({ materia: 'Física', unidades: [], nivel: 'Secundario' })
  m.validarCuestionario.mockReturnValue(null)
  m.bloqueoParaGenerar.mockResolvedValue(null)
})

describe('POST /api/teacher/diagnosticos/[id]/cuestionarios (AE3)', () => {
  it('materia sin programa: 400 con el texto, antes de validar el reparto, sin plan ni IA', async () => {
    const res = await pedir()
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe(PROGRAMA_PENDIENTE.bloqueo.generar('Física'))
    expect(m.validarCuestionario).not.toHaveBeenCalled()
    expect(m.bloqueoParaGenerar).not.toHaveBeenCalled()
    expect(m.guardAiCall).not.toHaveBeenCalled()
    expect(m.generateQuiz).not.toHaveBeenCalled()
  })

  it('con programa: sí valida el reparto (y acá lo rechaza por el reparto, no por el programa)', async () => {
    m.grupoDelDiagnostico.mockResolvedValue({ materia: 'Física', unidades: [{ id: 'u1' }], nivel: 'Secundario' })
    const res = await pedir()
    expect(m.validarCuestionario).toHaveBeenCalled()
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe(ERRORES_API.eseRepartoNoCorrespondeALa)
  })

  it('diagnóstico ajeno: 404 y no mira el programa', async () => {
    m.leerDiagnostico.mockResolvedValue(null)
    expect((await pedir()).status).toBe(404)
    expect(m.grupoDelDiagnostico).not.toHaveBeenCalled()
  })

  it('AD1: con todo bien guarda para aprobar y NO asigna', async () => {
    m.grupoDelDiagnostico.mockResolvedValue({ materia: 'Física', etiqueta: 'Física', unidades: [{ id: 'u1' }], nivel: 'Secundario' })
    m.validarCuestionario.mockReturnValue({ unidadId: null, temas: [{ id: 't1', nombre: 'T', preguntas: 1 }] })
    m.guardAiCall.mockResolvedValue({ ok: true, fail: vi.fn(), finish: vi.fn() })
    m.generateQuiz.mockResolvedValue({ ok: true, questions: [{ id: 'q1' }] })
    m.separarPorTemasPedidos.mockReturnValue({ dentro: [{ id: 'q1' }], fuera: [] })
    m.guardarParaAprobar.mockResolvedValue(55)
    const res = await pedir()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ quizId: 55, preguntas: 1, descartadas: 0 })
    expect(m.guardarParaAprobar).toHaveBeenCalledOnce()
    expect(m.guardarYAsignar).not.toHaveBeenCalled()
  })

  it('LS409b: la generación recibe un plazo global de ~110 s (maxDuration 120)', async () => {
    m.grupoDelDiagnostico.mockResolvedValue({ materia: 'Física', etiqueta: 'Física', unidades: [{ id: 'u1' }], nivel: 'Secundario' })
    m.validarCuestionario.mockReturnValue({ unidadId: null, temas: [{ id: 't1', nombre: 'T', preguntas: 1 }] })
    m.guardAiCall.mockResolvedValue({ ok: true, fail: vi.fn(), finish: vi.fn() })
    m.generateQuiz.mockResolvedValue({ ok: true, questions: [{ id: 'q1' }] })
    m.separarPorTemasPedidos.mockReturnValue({ dentro: [{ id: 'q1' }], fuera: [] })
    m.guardarParaAprobar.mockResolvedValue(55)
    await pedir()
    const opciones = m.generateQuiz.mock.calls[0][3] as { plazoMs: number }
    expect(opciones.plazoMs).toBeGreaterThan(100_000)
    expect(opciones.plazoMs).toBeLessThanOrEqual(110_000)
  })

  it('AD1: si la IA no devuelve preguntas, 409 y no guarda nada', async () => {
    m.grupoDelDiagnostico.mockResolvedValue({ materia: 'Física', unidades: [{ id: 'u1' }], nivel: 'Secundario' })
    m.validarCuestionario.mockReturnValue({ unidadId: null, temas: [{ id: 't1', nombre: 'T', preguntas: 1 }] })
    m.guardAiCall.mockResolvedValue({ ok: true, fail: vi.fn(), finish: vi.fn() })
    m.generateQuiz.mockResolvedValue({ ok: true, questions: [] })
    const res = await pedir()
    expect(res.status).toBe(409)
    expect(m.guardarParaAprobar).not.toHaveBeenCalled()
  })
})

describe('POST /api/teacher/diagnosticos/[id]/cuestionarios · LS255 · el texto de la falla', () => {
  beforeEach(() => {
    m.grupoDelDiagnostico.mockResolvedValue({ materia: 'Física', etiqueta: 'Física', unidades: [{ id: 'u1' }], nivel: 'Secundario' })
    m.validarCuestionario.mockReturnValue({ unidadId: null, temas: [{ id: 't1', nombre: 'T', preguntas: 1 }] })
    m.guardAiCall.mockResolvedValue({ ok: true, fail: vi.fn(), finish: vi.fn() })
  })

  it('salida vacía por el tope: un solo intento, la fila de uso como fallida y el mismo texto que un error de lectura', async () => {
    m.generateQuiz.mockRejectedValue(new ErrorTopeDeSalida({ tokensDeSalida: 8000 }))
    const res = await pedir()
    expect(res.status).toBe(502)
    expect((await res.json()).error).toBe(GENERACION_FALLO.noSePudoArmar)
    expect(m.generateQuiz).toHaveBeenCalledTimes(1)
  })

  it('un error de lectura (JSON/esquema) se reintenta una vez y dice el mismo texto', async () => {
    m.generateQuiz.mockRejectedValue(new Error('No object generated: could not parse the response.'))
    const res = await pedir()
    expect(res.status).toBe(502)
    expect((await res.json()).error).toBe(GENERACION_FALLO.noSePudoArmar)
    expect(m.generateQuiz).toHaveBeenCalledTimes(2)
  })

  it('cualquier otro error sigue con su texto de siempre', async () => {
    m.generateQuiz.mockRejectedValue(new Error('boom'))
    const res = await pedir()
    expect((await res.json()).error).toBe(ERRORES_API.noSePudoGenerarEsteCuestionario)
    expect(m.generateQuiz).toHaveBeenCalledTimes(1)
  })
})
