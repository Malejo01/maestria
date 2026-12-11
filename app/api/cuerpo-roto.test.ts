import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS295 · Un cuerpo que no es JSON (vacío, cortado, un texto suelto) da 400 con un
 * texto amable, antes de abrir uso de IA o de tocar la base. Antes caía en el
 * catch general y respondía 500. Tres rutas de las tres familias: docente con
 * base, IA que abre uso, y alumno con base.
 */
const m = vi.hoisted(() => ({ base: 0, ia: 0 }))

vi.mock('ai', () => ({ generateText: vi.fn(), streamText: vi.fn(), generateObject: vi.fn() }))
vi.mock('@ai-sdk/google', () => ({ createGoogleGenerativeAI: () => (modelId: string) => ({ modelId }) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn(), captureAiSchemaFailure: vi.fn() }))
vi.mock('@/lib/ai-guard', () => ({
  guardAiCall: vi.fn(async () => {
    m.ia += 1
    return { ok: false, response: new Response(null, { status: 500 }) }
  }),
  cerrarComoFallida: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({
  getSession: vi.fn(async () => ({ user: { id: 'u1' } })),
  getViewer: vi.fn(async () => ({ id: 'u1', isGuest: false, role: 'ALUMNO', email: 'a@x.invalid' })),
  getTeacherViewer: vi.fn(async () => ({ id: 'docente-1', email: 'd@x.invalid' })),
}))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaCrearGrupo: vi.fn(), bloqueoParaGenerar: vi.fn() }))
vi.mock('@/lib/db', () => ({
  sql: Object.assign(
    vi.fn(async () => {
      m.base += 1
      return []
    }),
    { transaction: vi.fn(async () => { m.base += 1; return [] }) },
  ),
}))

import { PEDIDO_ILEGIBLE } from '@/lib/cuerpo-json'
import { POST as crearGrupo } from './teacher/classrooms/route'
import { POST as explicarError } from './explain-error/route'
import { POST as guardarResultado } from './quiz/save-result/route'
import { POST as generarCuestionario } from './generate-quiz/route'

const roto = (cuerpo: string) => new Request('http://x.test/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: cuerpo })
const CUERPOS_ROTOS = ['', '{"nombre":', 'esto no es json', 'null', '[1]']

beforeEach(() => {
  m.base = 0
  m.ia = 0
})

describe.each([
  ['crear un grupo', crearGrupo],
  ['explicar el error', explicarError],
  ['guardar el resultado', guardarResultado],
  ['generar un cuestionario', generarCuestionario],
] as const)('%s con el cuerpo roto', (_n, handler) => {
  it.each(CUERPOS_ROTOS)('cuerpo %j: 400 amable', async (c) => {
    const res = await handler(roto(c))
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe(PEDIDO_ILEGIBLE)
  })

  it('no abre uso de IA ni toca la base', async () => {
    await handler(roto('{"x":'))
    expect(m.ia).toBe(0)
    expect(m.base).toBe(0)
  })
})
