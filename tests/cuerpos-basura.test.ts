import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS365 · Cuerpos basura en las rutas que escriben o llaman a la IA: 400 (no 500), y sin abrir un uso de IA ni tocar la base.
 */
const m = vi.hoisted(() => ({ guard: vi.fn(), sql: vi.fn() }))
const usuario = { id: 'u1', email: 'u@ejemplo.test', role: 'DOCENTE', isGuest: false, displayName: 'U', name: 'U' }
vi.mock('@/lib/auth-session', () => ({
  getViewer: async () => usuario,
  getTeacherViewer: async () => usuario,
  getAdminViewer: async () => usuario,
  getUserId: async () => 'u1',
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn(), captureAiSchemaFailure: vi.fn() }))
// CK4 · Los proveedores de IA y Sentry los carga `lib/modelos-ia` al importarse (más de 1 s de transformar y evaluar); con un pedido inválido la ruta no los usa.
vi.mock('@ai-sdk/anthropic', () => ({ createAnthropic: () => (modelId: string) => ({ modelId }) }))
vi.mock('@ai-sdk/gateway', () => ({ createGateway: () => (modelId: string) => ({ modelId }) }))
vi.mock('@sentry/nextjs', () => ({ captureMessage: vi.fn(), captureException: vi.fn() }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall: async (...a: unknown[]) => { m.guard(...a); return { ok: false, response: Response.json({ error: 'tope' }, { status: 429 }) } }, cerrarComoFallida: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: Object.assign((...a: unknown[]) => { m.sql(...a); return Promise.resolve([]) }, { query: async () => [], transaction: async () => [] }) }))

/**
 * CK4 · Lo que una ruta solo toca DESPUÉS de validar el cuerpo se simula con un cuerpo que, si llegara a llamarse, tira: con un cuerpo basura
 * la ruta tiene que cortar antes (400), así que no se paga la transformación de lo que cargan y, si una ruta dejara pasar el pedido,
 * el test se pone en rojo (500) igual que antes.
 */
const sinLlamar = vi.hoisted(() => (...nombres: string[]) =>
  Object.fromEntries(nombres.map((n) => [n, () => { throw new Error(`${n}: con un cuerpo basura la ruta tenía que cortar antes de llegar acá`) }])))
vi.mock('@/lib/lectura-programa-server', () => sinLlamar('extraerTextoDePrograma', 'parserPara'))
vi.mock('@/lib/leer-programa-ia', () => sinLlamar('armarRespuestaDelPrograma', 'leerProgramaConModelo', 'leerProgramaDeArchivoConModelo', 'parseHeuristic'))
vi.mock('@/lib/hitos-server', () => sinLlamar('marcarPorEntregaDespues'))
vi.mock('@/lib/tipos-moodle-server', () => sinLlamar('laBaseAceptaElTipo'))
vi.mock('@/lib/a-reforzar-server', () => sinLlamar('resolverPorAciertos'))
vi.mock('@/lib/practica-extra-server', () => sinLlamar('grupoDeLaPracticaExtra'))
vi.mock('@/lib/mail-practico-server', () => sinLlamar('avisarQuePractico'))
vi.mock('@/lib/tarea-alumno-server', () => sinLlamar('preguntasDeLaTarea'))
vi.mock('@/lib/corregir-servidor', () => sinLlamar('recalcularIntento'))
vi.mock('@/lib/materia-personal-server', () => sinLlamar('materiaPersonalDelAlumno'))
vi.mock('@/lib/respuestas-reveladas-server', () => sinLlamar('feedbacksDelIntento', 'reveladasDelIntento', 'tieneLa057'))
vi.mock('@/lib/destinatarios-server', () => sinLlamar('conDestinatarios'))
vi.mock('@/lib/intento-idempotente-server', () => sinLlamar('buscarIntentoPrevio', 'esDuplicado', 'limpiarClientAttemptId'))
vi.mock('@/lib/veredicto-corta', () => sinLlamar('leerVeredicto'))
vi.mock('@/lib/grupos-docente-server', async (orig) => ({ ...(await orig<object>()), grupoDelDocente: async () => ({ id: 1 }) }))

const pedido = (cuerpo: string | undefined, tipo = 'application/json') =>
  new Request('http://localhost/x', { method: 'POST', body: cuerpo, headers: { 'content-type': tipo } })
const ctx = (params: { id: string }) => ({ params: Promise.resolve(params) })

beforeEach(() => { m.guard.mockClear(); m.sql.mockClear() })

describe('LS365 · practica-temas: un cuerpo que no es un objeto', () => {
  it.each(['"x"', '123', 'null', '[]', '{', ''])('PATCH con %s da 400', async (cuerpo) => {
    const { PATCH } = await import('@/app/api/teacher/classrooms/[id]/practica-temas/route')
    const res = await PATCH(pedido(cuerpo || undefined), ctx({ id: '1' }))
    expect(res.status).toBe(400)
  })
})

describe('LS365 · parse-program: un cuerpo que no es un formulario', () => {
  it.each(['{}', '', '"x"'])('POST con %s da 400 y no abre uso de IA', async (cuerpo) => {
    const { POST } = await import('@/app/api/curriculum/parse-program/route')
    const res = await POST(pedido(cuerpo || undefined))
    expect(res.status).toBe(400)
    expect(m.guard).not.toHaveBeenCalled()
  })
})

describe('LS365 · rubrica: la consigna es un texto', () => {
  it.each([{ consigna: { a: 1 } }, { consigna: ['x'.repeat(20)] }, { consigna: 12345678901234 }, {}])('%j da 400 sin abrir uso de IA', async (cuerpo) => {
    const { POST } = await import('@/app/api/teacher/ensayos/rubrica/route')
    const res = await POST(pedido(JSON.stringify(cuerpo)))
    expect(res.status).toBe(400)
    expect(m.guard).not.toHaveBeenCalled()
  })
})

describe('LS365 · revancha: sin pregunta no hay revancha', () => {
  it.each([{}, { question: '' }, { question: { a: 1 } }, { question: 5 }, { question: '   ' }])('%j da 400 sin abrir uso de IA', async (cuerpo) => {
    const { POST } = await import('@/app/api/quiz/revancha/route')
    const res = await POST(pedido(JSON.stringify(cuerpo)))
    expect(res.status).toBe(400)
    expect(m.guard).not.toHaveBeenCalled()
  })
})

describe('LS365 · generate-quiz: materia, temas y modo', () => {
  it.each([
    {}, { subject: 'Mat' }, { subject: 'Mat', topics: 'x', mode: 'practico' }, { subject: 'Mat', topics: [5], mode: 'practico' },
    { subject: { a: 1 }, topics: [{ id: 'a', name: 'b' }], mode: 'practico' }, { subject: 'Mat', topics: [{ id: 'a', name: 'b' }] },
    { subject: '  ', topics: [{ id: 'a', name: 'b' }], mode: 'practico' },
  ])('%j no se acepta', async (cuerpo) => {
    const { resolveQuizRequest } = await import('@/lib/quiz-generation')
    expect(resolveQuizRequest(cuerpo).ok).toBe(false)
  })
  it('un pedido completo sigue pasando', async () => {
    const { resolveQuizRequest } = await import('@/lib/quiz-generation')
    expect(resolveQuizRequest({ subject: 'Matemática', topics: [{ id: 'a', name: 'Fracciones' }], mode: 'practico' }).ok).toBe(true)
  })
})

describe('LS365 · save-result: cifras y textos del cliente', () => {
  it.each([
    {}, { subject: 'M', mode: 'p', topics: [], totalQuestions: -1, correctAnswers: 0, score: 5 },
    { subject: 'M', mode: 'p', topics: [], totalQuestions: 5, correctAnswers: 99999999999, score: 5 },
    { subject: 'M', mode: 'p', topics: [], totalQuestions: 5, correctAnswers: 3, score: 99 },
    { subject: { a: 1 }, mode: 'p', topics: [], totalQuestions: 5, correctAnswers: 3, score: 5 },
    { subject: 'x'.repeat(1_000_000), mode: 'p', topics: [], totalQuestions: 5, correctAnswers: 3, score: 5 },
    { subject: 'M', mode: 'p', topics: { x: { y: 1 } }, totalQuestions: 5, correctAnswers: 3, score: 5 },
    { subject: 'M', mode: 'p', topics: [], totalQuestions: 5, correctAnswers: 3, score: 5, answers: 'x' },
  ])('%j da 400 y no toca la base', async (cuerpo) => {
    const { POST } = await import('@/app/api/quiz/save-result/route')
    const res = await POST(pedido(JSON.stringify(cuerpo)))
    expect(res.status).toBe(400)
    expect(m.sql).not.toHaveBeenCalled()
  })
})
