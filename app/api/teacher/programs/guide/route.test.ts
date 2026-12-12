import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS286 · El pedido de /guide arma el prompt con lo que manda el navegador (unidad ancla, temas, rechazados): sin tope de largo ni
 * de cantidad, un pedido de varios MB iba entero al modelo (costo). Un pedido que no cumple el esquema es 400 y NO abre el guard.
 */
const { sqlMock, guardAiCall, generateObject } = vi.hoisted(() => ({ sqlMock: vi.fn(), guardAiCall: vi.fn(), generateObject: vi.fn() }))
vi.mock('ai', () => ({ generateObject }))
vi.mock('@ai-sdk/google', () => ({ createGoogleGenerativeAI: () => (modelo: string) => ({ modelo }) }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => ({ id: 'd1', email: 'd@x.com', role: 'DOCENTE', isGuest: false }) }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaGenerar: async () => null }))
vi.mock('@/lib/ai-guard', () => ({
  guardAiCall,
  cerrarComoFallida: async (g: { fail: () => Promise<void> }) => {
    try {
      await g.fail()
    } catch {}
  },
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn(), captureAiSchemaFailure: vi.fn(), captureFileParsingFailure: vi.fn() }))

import { POST } from './route'

const valido = { sourceFileName: 'programa.pdf', seedUnitName: 'Unidad 1', seedTopics: ['Tema uno', 'Tema dos'] }
const pedir = (cuerpo: unknown) => POST(new Request('http://localhost/api/teacher/programs/guide', { method: 'POST', body: JSON.stringify(cuerpo) }))

beforeEach(() => {
  vi.clearAllMocks()
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => (partes.join('?').includes('FROM users') ? [{ role: 'DOCENTE' }] : []))
})

describe('POST /api/teacher/programs/guide · tope del pedido', () => {
  it.each([
    ['un tema de un millón de caracteres', { ...valido, seedTopics: ['a'.repeat(1_000_000), 'b'] }],
    ['miles de temas ancla', { ...valido, seedTopics: Array.from({ length: 5_000 }, (_, i) => `Tema ${i}`) }],
    ['un nombre de unidad ancla enorme', { ...valido, seedUnitName: 'u'.repeat(100_000) }],
    ['un nombre de archivo enorme', { ...valido, sourceFileName: 'f'.repeat(100_000) }],
  ])('%s: 400 y no abre el guard ni consulta archivos', async (_nombre, cuerpo) => {
    const res = await pedir(cuerpo)
    expect(res.status).toBe(400)
    expect(guardAiCall).not.toHaveBeenCalled()
    expect(generateObject).not.toHaveBeenCalled()
    expect(sqlMock.mock.calls.some((c) => (c[0] as TemplateStringsArray).join('?').includes('teacher_program_uploads'))).toBe(false)
  })

  it('LS286b · las listas de rechazados que se pasan del tope se recortan: el pedido NO da 400 (llega a buscar el archivo)', async () => {
    const res = await pedir({ ...valido, rejectedUnitNames: Array.from({ length: 5_000 }, (_, i) => `Unidad ${i}`), rejectedTopicNames: ['x'.repeat(500_000)] })
    expect(res.status).toBe(404)
  })

  it('un pedido normal sigue andando: llega a buscar el archivo temporal (404 si no está)', async () => {
    const res = await pedir({ ...valido, rejectedUnitNames: ['Una'], rejectedTopicNames: ['Otra'], guidanceNote: 'nota' })
    expect(res.status).toBe(404)
    expect(sqlMock.mock.calls.some((c) => (c[0] as TemplateStringsArray).join('?').includes('teacher_program_uploads'))).toBe(true)
  })
})
