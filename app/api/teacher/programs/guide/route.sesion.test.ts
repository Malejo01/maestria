import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS302b · autocompletar con la guía de la IA (abre uso de IA): sin sesión o invitado 401; alumno 403;
 * el plan puede bloquear; un pedido inválido da 400 sin buscar el archivo ni abrir uso; el archivo
 * temporal de otra persona o vencido da 404 sin abrir uso. No cubre el camino feliz (lee un archivo y
 * llama al modelo): eso lo cubren los tests de la lectura de programas. IA simulada.
 */
const m = vi.hoisted(() => ({
  viewer: { id: 'docente-1', email: 'd@x.invalid', isGuest: false } as { id: string; email: string; isGuest: boolean } | null,
  rol: 'DOCENTE' as string | null,
  archivos: [] as unknown[],
  bloqueo: null as Response | null,
  consultas: [] as { texto: string; valores: unknown[] }[],
  guard: vi.fn(),
}))

vi.mock('ai', () => ({ generateObject: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer: vi.fn(async () => m.viewer) }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall: m.guard }))
vi.mock('@/lib/modelos-ia', () => ({ modeloPara: () => ({ modelo: { modelId: 'simulado' } }) }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaGenerar: vi.fn(async () => m.bloqueo) }))
vi.mock('@/lib/observability', () => ({ captureAiSchemaFailure: vi.fn(), captureFileParsingFailure: vi.fn(), captureRouteFailure: vi.fn() }))
vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (p: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = p.join('?')
    m.consultas.push({ texto, valores })
    if (texto.includes('FROM users')) return m.rol ? [{ role: m.rol }] : []
    if (texto.includes('teacher_program_uploads')) return m.archivos
    return []
  }),
}))

import { POST } from './route'

const VALIDO = { sourceFileName: 'programa.pdf', seedUnitName: 'Unidad 1', seedTopics: ['Tema A', 'Tema B'] }
const pedir = (c: unknown) => POST(new Request('http://x.test/api', { method: 'POST', body: typeof c === 'string' ? c : JSON.stringify(c) }))

beforeEach(() => {
  m.viewer = { id: 'docente-1', email: 'd@x.invalid', isGuest: false }
  m.rol = 'DOCENTE'
  m.archivos = []
  m.bloqueo = null
  m.consultas = []
  m.guard.mockReset()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('POST /api/teacher/programs/guide', () => {
  it('sin sesión: 401 y no toca la base ni la IA', async () => {
    m.viewer = null
    expect((await pedir(VALIDO)).status).toBe(401)
    expect(m.consultas).toHaveLength(0)
    expect(m.guard).not.toHaveBeenCalled()
  })

  it('invitado: 401', async () => {
    m.viewer = { id: 'guest_1', email: '', isGuest: true }
    expect((await pedir(VALIDO)).status).toBe(401)
    expect(m.guard).not.toHaveBeenCalled()
  })

  it('alumno: 403 sin abrir uso', async () => {
    m.rol = 'ALUMNO'
    expect((await pedir(VALIDO)).status).toBe(403)
    expect(m.guard).not.toHaveBeenCalled()
  })

  it('plan vencido: devuelve el bloqueo y no sigue', async () => {
    m.bloqueo = new Response('{}', { status: 402 })
    expect((await pedir(VALIDO)).status).toBe(402)
    expect(m.guard).not.toHaveBeenCalled()
  })

  it.each([
    ['sin archivo', { ...VALIDO, sourceFileName: '' }],
    ['menos de dos temas', { ...VALIDO, seedTopics: ['Tema A'] }],
    ['reintentos de más', { ...VALIDO, retryCount: 99 }],
    ['nota de más de 1000', { ...VALIDO, guidanceNote: 'x'.repeat(1001) }],
  ])('pedido inválido (%s): 400 sin buscar el archivo ni abrir uso', async (_n, c) => {
    expect((await pedir(c)).status).toBe(400)
    expect(m.consultas.some((q) => q.texto.includes('teacher_program_uploads'))).toBe(false)
    expect(m.guard).not.toHaveBeenCalled()
  })

  it('archivo temporal inexistente, vencido o de otra persona: 404 sin abrir uso, buscado por el id de la docente', async () => {
    const res = await pedir(VALIDO)
    expect(res.status).toBe(404)
    const busqueda = m.consultas.find((q) => q.texto.includes('teacher_program_uploads'))!
    expect(busqueda.valores).toEqual(['docente-1', 'programa.pdf'])
    expect(busqueda.texto).toMatch(/expires_at > NOW\(\)/)
    expect(m.guard).not.toHaveBeenCalled()
  })
})
