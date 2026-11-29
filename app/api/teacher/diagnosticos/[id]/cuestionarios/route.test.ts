import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  getTeacherViewer: vi.fn(),
  guardAiCall: vi.fn(),
  bloqueoParaGenerar: vi.fn(),
  generateQuiz: vi.fn(),
  validarCuestionario: vi.fn(),
  leerDiagnostico: vi.fn(),
  grupoDelDiagnostico: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: m.getTeacherViewer }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall: m.guardAiCall }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaGenerar: m.bloqueoParaGenerar }))
vi.mock('@/lib/quiz-generation', () => ({ generateQuiz: m.generateQuiz }))
vi.mock('@/lib/diagnostico', () => ({ validarCuestionario: m.validarCuestionario }))
vi.mock('@/lib/diagnostico-resultados', () => ({ separarPorTemasPedidos: vi.fn() }))
vi.mock('@/lib/diagnostico-server', () => ({
  grupoDelDiagnostico: m.grupoDelDiagnostico,
  guardarYAsignar: vi.fn(),
  leerDiagnostico: m.leerDiagnostico,
  parametrosDeGeneracion: vi.fn(),
}))

import { PROGRAMA_PENDIENTE } from '@/lib/textos'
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
    expect((await res.json()).error).toBe('Ese reparto no corresponde al programa')
  })

  it('diagnóstico ajeno: 404 y no mira el programa', async () => {
    m.leerDiagnostico.mockResolvedValue(null)
    expect((await pedir()).status).toBe(404)
    expect(m.grupoDelDiagnostico).not.toHaveBeenCalled()
  })
})
