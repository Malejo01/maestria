import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS404 · El título propio de un cuestionario de diagnóstico (hasta 80 en la pantalla) no admite caracteres de control; se mide antes de abrir la IA. */
const m = vi.hoisted(() => ({ guardAiCall: vi.fn(), bloqueoParaGenerar: vi.fn() }))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'docente', email: 'd@example.com' }) }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall: m.guardAiCall }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaGenerar: m.bloqueoParaGenerar }))
vi.mock('@/lib/quiz-generation', async (importar) => ({ ...(await importar<typeof import('@/lib/quiz-generation')>()), generateQuiz: vi.fn() }))
vi.mock('@/lib/diagnostico', () => ({ validarCuestionario: vi.fn(() => null) }))
vi.mock('@/lib/diagnostico-resultados', () => ({ separarPorTemasPedidos: vi.fn() }))
vi.mock('@/lib/diagnostico-server', () => ({
  grupoDelDiagnostico: vi.fn(),
  guardarParaAprobar: vi.fn(),
  guardarYAsignar: vi.fn(),
  leerDiagnostico: vi.fn(),
  parametrosDeGeneracion: vi.fn(),
}))

import { POST } from './route'

const pedir = (extra: Record<string, unknown>) =>
  POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ unidadId: null, temas: [{ id: 't1', preguntas: 3 }], ...extra }) }), { params: Promise.resolve({ id: '12' }) })

beforeEach(() => vi.clearAllMocks())

describe('POST /api/teacher/diagnosticos/[id]/cuestionarios · LS404', () => {
  it('un título con un carácter de control: 400 y no abre la IA ni el plan', async () => {
    for (const titulo of ['Parcial\u0000', 'Par\ncial', 'Par\u007Fcial', 'Par\u2028cial']) {
      expect((await pedir({ titulo })).status, JSON.stringify(titulo)).toBe(400)
    }
    expect(m.bloqueoParaGenerar).not.toHaveBeenCalled()
    expect(m.guardAiCall).not.toHaveBeenCalled()
  })
  it('un título de más de 80: 400', async () => {
    expect((await pedir({ titulo: 'a'.repeat(81) })).status).toBe(400)
  })
})
