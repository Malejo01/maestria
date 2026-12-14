/**
 * BE1 · La práctica del alumno pasa por el verificador de claves. El alumno nunca recibe una pregunta
 * «sin verificar»: si el verificador falla, la pregunta se reemplaza o se descarta, y sólo si no salió
 * ninguna verificada se entregan las que hay (sin marca). El docente sigue como antes.
 * Con la IA simulada: el modelo que genera y el que verifica son el mismo `generateObject`, y se
 * distinguen por el pedido (el de generación pide «exactamente N preguntas»).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { generateObject, generateText, guardFinish, guardFail, guardAiCall, sqlMock, getViewer, bloqueoParaGenerar, perfilSinRomper, accesoParaGenerar, registrarUso } = vi.hoisted(() => ({
  generateObject: vi.fn(),
  generateText: vi.fn(),
  guardFinish: vi.fn(),
  guardFail: vi.fn(),
  guardAiCall: vi.fn(),
  sqlMock: vi.fn(),
  getViewer: vi.fn(),
  bloqueoParaGenerar: vi.fn(),
  perfilSinRomper: vi.fn(),
  accesoParaGenerar: vi.fn(),
  registrarUso: vi.fn(),
}))

vi.mock('ai', () => ({ generateObject, generateText }))
vi.mock('@ai-sdk/google', () => ({ createGoogleGenerativeAI: () => (model: string) => ({ modelId: model }) }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall }))
vi.mock('@/lib/observability', () => ({ captureAiSchemaFailure: vi.fn(), captureRouteFailure: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getViewer }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaGenerar }))
vi.mock('@/lib/fichas-server', () => ({ perfilSinRomper }))
vi.mock('@/lib/autodidacta-server', () => ({ accesoParaGenerar, registrarUso }))

import { crearLectorDeEventos, TIPO_NDJSON, type EventoDeGeneracion } from '@/lib/stream-generacion'
import { POST } from './route'

const LETRAS = 'abcdefghijklmnopqrstuvwxyz'
let n = 0
function preguntas(cantidad: number) {
  return Array.from({ length: cantidad }, (_, j) => {
    n++
    return {
      id: `g${n}`,
      topic: 'algebra',
      topicName: 'Álgebra',
      question: `Explicá el concepto ${LETRAS[n % 26]}${LETRAS[Math.floor(n / 26) % 26]}${LETRAS[j]}`,
      explanation: 'Porque sí.',
      type: 'multiple_choice' as const,
      options: ['uno', 'dos', 'tres', 'cuatro'],
      correctAnswer: 1,
    }
  })
}
const cantidadPedida = (args: { schemaDescription?: string }) => Number(args.schemaDescription?.match(/exactamente (\d+) preguntas/)?.[1] ?? 0)
const esGeneracion = (args: { schemaDescription?: string }) => cantidadPedida(args) > 0

/** Modelo simulado: genera bien y el verificador se comporta como diga `verificador`. */
function simular(verificador: 'ok' | 'falla') {
  generateObject.mockImplementation(async (args: { schemaDescription?: string; prompt?: string }) => {
    if (esGeneracion(args)) return { object: { questions: preguntas(cantidadPedida(args)) }, usage: undefined }
    if (verificador === 'falla') throw new Error('el verificador no responde')
    // Resuelve a ciegas (la clave es la opción B) y sostiene la explicación.
    const esCiego = !/explicaci/i.test(String(args.prompt)) || /a ciegas|resolv/i.test(String(args.prompt))
    return { object: esCiego ? { respuesta: 'B', justificacion: 'x' } : { sostiene: true, motivo: 'x' }, usage: { inputTokens: 100, outputTokens: 20 } }
  })
}

const ALUMNO = { ok: true, viewer: { id: 'u1', role: 'ALUMNO', isGuest: false, displayName: 'A', email: 'a@b.c' }, actor: 'alumno', finish: guardFinish, fail: guardFail }
const INVITADO = { ...ALUMNO, viewer: { id: 'guest_1', role: 'ALUMNO', isGuest: true, displayName: 'G', email: null }, actor: 'guest' }
const DOCENTE = { ...ALUMNO, viewer: { id: 'd1', role: 'DOCENTE', isGuest: false, displayName: 'D', email: 'd@b.c' }, actor: 'docente' }

function request(body: Record<string, unknown> = {}, accept: string | null = null) {
  return new Request('http://localhost/api/generate-quiz', {
    method: 'POST',
    headers: accept ? { accept } : {},
    body: JSON.stringify({
      subject: 'Matemática',
      topics: [{ id: 't1', name: 'Álgebra' }],
      mode: 'practico',
      questionCount: 4,
      nivel: 'Secundario',
      grado: '4to Año',
      questionTypes: ['multiple_choice'],
      ...body,
    }),
  })
}

async function leer(response: Response): Promise<EventoDeGeneracion[]> {
  const lector = crearLectorDeEventos()
  const texto = await response.text()
  return [...lector.empujar(texto), ...lector.cerrar()]
}

const anotacionesDelVerificador = () => sqlMock.mock.calls.filter((c) => String((c[0] as string[]).join('?')).includes("'verificar_pregunta'"))

const VERIFICADOR_ANTES = process.env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA

beforeEach(() => {
  vi.clearAllMocks()
  n = 0
  delete process.env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA
  for (const m of ['log', 'warn', 'error'] as const) vi.spyOn(console, m).mockImplementation(() => {})
  getViewer.mockResolvedValue(null)
  bloqueoParaGenerar.mockResolvedValue(null)
  accesoParaGenerar.mockResolvedValue({ personal: false })
  guardAiCall.mockResolvedValue(ALUMNO)
  sqlMock.mockResolvedValue([])
  generateText.mockRejectedValue(new Error('sin texto'))
})

afterEach(() => {
  vi.restoreAllMocks()
  if (VERIFICADOR_ANTES === undefined) delete process.env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA
  else process.env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA = VERIFICADOR_ANTES
})

describe('BE1 · respuesta JSON del alumno', () => {
  it('el verificador falla: la práctica no queda vacía y ninguna pregunta lleva la marca «sinVerificar»', async () => {
    simular('falla')
    const res = await POST(request())
    expect(res.status).toBe(200)
    const cuerpo = await res.json()
    expect(cuerpo.questions.length).toBeGreaterThan(0)
    expect(JSON.stringify(cuerpo)).not.toMatch(/sinVerificar/)
    expect(guardFinish).toHaveBeenCalledTimes(1)
  })

  it('el verificador responde bien: salen todas, sin marca, y cada llamada queda anotada con el alumno', async () => {
    simular('ok')
    const cuerpo = await (await POST(request())).json()
    expect(cuerpo.questions).toHaveLength(4)
    expect(JSON.stringify(cuerpo)).not.toMatch(/sinVerificar/)
    const anotadas = anotacionesDelVerificador()
    expect(anotadas.length).toBe(8) // dos llamadas por pregunta
    // userId e isGuest del alumno (valores del INSERT: user_id, is_guest, ...)
    expect(anotadas[0].slice(1, 3)).toEqual(['u1', false])
  })

  it('un invitado queda anotado como invitado', async () => {
    guardAiCall.mockResolvedValue(INVITADO)
    simular('ok')
    await POST(request())
    expect(anotacionesDelVerificador()[0].slice(1, 3)).toEqual(['guest_1', true])
  })

  it('MAESTRIA_MODELO_VERIFICAR_PREGUNTA=ninguno: el camino de siempre, sin verificador', async () => {
    process.env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA = 'ninguno'
    simular('ok')
    const cuerpo = await (await POST(request())).json()
    expect(cuerpo.questions).toHaveLength(4)
    expect(generateObject).toHaveBeenCalledTimes(1)
    expect(anotacionesDelVerificador()).toHaveLength(0)
  })

  it('al docente no le cambia nada: no se verifica en la respuesta JSON', async () => {
    guardAiCall.mockResolvedValue(DOCENTE)
    getViewer.mockResolvedValue(DOCENTE.viewer)
    simular('ok')
    const cuerpo = await (await POST(request())).json()
    expect(cuerpo.questions).toHaveLength(4)
    expect(generateObject).toHaveBeenCalledTimes(1)
    expect(anotacionesDelVerificador()).toHaveLength(0)
  })
})

describe('BE1 · stream del alumno', () => {
  it('el verificador falla: llegan preguntas sin la marca y el stream cierra con fin', async () => {
    simular('falla')
    const eventos = await leer(await POST(request({}, TIPO_NDJSON)))
    const delStream = eventos.filter((e) => e.tipo === 'pregunta') as Extract<EventoDeGeneracion, { tipo: 'pregunta' }>[]
    expect(delStream.length).toBeGreaterThan(0)
    expect(delStream.some((e) => 'sinVerificar' in e)).toBe(false)
    expect(eventos.at(-1)?.tipo).toBe('fin')
  })
})

describe('BE1 · corte del cliente, errores y válvula', () => {
  it('si el cliente ya cortó, no se pide ningún lote', async () => {
    simular('ok')
    const corte = new AbortController()
    corte.abort()
    const req = new Request('http://localhost/api/generate-quiz', {
      method: 'POST',
      signal: corte.signal,
      body: JSON.stringify({ subject: 'Matemática', topics: [{ id: 't1', name: 'Álgebra' }], mode: 'practico', questionCount: 4, nivel: 'Secundario', grado: '4to Año', questionTypes: ['multiple_choice'] }),
    })
    await POST(req)
    expect(generateObject).not.toHaveBeenCalled()
  })

  it('si generateQuiz lanza: 502, una sola fila cerrada como fallida y ningún finish', async () => {
    generateObject.mockRejectedValue(new Error('rota'))
    const res = await POST(request())
    expect(res.status).toBe(502)
    expect(guardFail).toHaveBeenCalledTimes(1)
    expect(guardFinish).not.toHaveBeenCalled()
  })

})
