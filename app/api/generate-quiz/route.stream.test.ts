/**
 * Tanda AM · AM1 — `POST /api/generate-quiz` con `Accept: application/x-ndjson`.
 * Con modelo simulado. Sin ese encabezado la ruta responde como siempre (lo
 * cubren route.test.ts, invitado.test.ts y practica-extra.test.ts, sin tocar).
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

import { captureRouteFailure } from '@/lib/observability'
import { IaNoDisponibleError } from '@/lib/ia-no-disponible-error'
import { crearLectorDeEventos, TIPO_NDJSON, type EventoDeGeneracion } from '@/lib/stream-generacion'
import { cobroEsValido } from '@/lib/cobro-del-diagnostico-server'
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

const cantidadPedida = (args: { schemaDescription: string }) => Number(args.schemaDescription.match(/exactamente (\d+) preguntas/)?.[1] ?? 0)

function request(body: Record<string, unknown> = {}, accept: string | null = TIPO_NDJSON) {
  return new Request('http://localhost/api/generate-quiz', {
    method: 'POST',
    headers: accept ? { accept } : {},
    body: JSON.stringify({
      subject: 'Matemática',
      topics: [{ id: 't1', name: 'Álgebra' }, { id: 't2', name: 'Funciones' }],
      mode: 'practico',
      questionCount: 8,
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

const VERIFICADOR_ANTES = process.env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA

beforeEach(() => {
  vi.clearAllMocks()
  n = 0
  // AS0: estos tests son de la generación; el verificador de claves se prueba aparte, abajo.
  process.env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA = 'ninguno'
  for (const m of ['log', 'warn', 'error'] as const) vi.spyOn(console, m).mockImplementation(() => {})
  getViewer.mockResolvedValue(null)
  bloqueoParaGenerar.mockResolvedValue(null)
  accesoParaGenerar.mockResolvedValue({ personal: false })
  guardAiCall.mockResolvedValue({
    ok: true,
    viewer: { id: 'u1', role: 'ALUMNO', isGuest: false, displayName: 'A', email: 'a@b.c' },
    actor: 'alumno',
    finish: guardFinish,
    fail: guardFail,
  })
  sqlMock.mockResolvedValue([])
  generateText.mockRejectedValue(new Error('sin texto'))
  generateObject.mockImplementation(async (args: { schemaDescription: string }) => ({ object: { questions: preguntas(cantidadPedida(args)) }, usage: undefined }))
})

afterEach(() => {
  vi.restoreAllMocks()
  if (VERIFICADOR_ANTES === undefined) delete process.env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA
  else process.env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA = VERIFICADOR_ANTES
})

describe('AS0 · verificador de claves en la ruta', () => {
  it('con el verificador prendido y sin respuesta válida (docente): las preguntas salen con sinVerificar y cada llamada queda en ai_usage_log', async () => {
    delete process.env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA
    // BE1: al docente la pregunta sale marcada; al alumno nunca (route.verificador-alumno.test.ts).
    guardAiCall.mockResolvedValue({ ok: true, viewer: { id: 'd1', role: 'DOCENTE', isGuest: false, displayName: 'D', email: 'd@b.c' }, actor: 'docente', finish: guardFinish, fail: guardFail })
    const eventos = await leer(await POST(request()))
    const delStream = eventos.filter((e) => e.tipo === 'pregunta') as Extract<EventoDeGeneracion, { tipo: 'pregunta' }>[]
    expect(delStream).toHaveLength(8)
    // El mock devuelve preguntas donde el verificador espera su veredicto: no se pudo verificar, pero nada se bloquea.
    expect(delStream.every((e) => e.sinVerificar === true)).toBe(true)
    expect(eventos.at(-1)).toEqual({ tipo: 'fin', recibidas: 8, faltan: 0 })
    const anotaciones = sqlMock.mock.calls.filter((c) => String((c[0] as string[]).join('?')).includes("'verificar_pregunta'"))
    expect(anotaciones).toHaveLength(16) // 2 llamadas por pregunta
    expect(guardFinish).toHaveBeenCalledTimes(1)
  })

  it('con MAESTRIA_MODELO_VERIFICAR_PREGUNTA=ninguno no se llama al verificador ni se marca nada', async () => {
    const eventos = await leer(await POST(request()))
    const delStream = eventos.filter((e) => e.tipo === 'pregunta') as Extract<EventoDeGeneracion, { tipo: 'pregunta' }>[]
    expect(delStream.some((e) => 'sinVerificar' in e)).toBe(false)
    expect(generateObject).toHaveBeenCalledTimes(2)
  })
})

describe('POST con Accept ndjson', () => {
  it('inicio, una pregunta por pregunta y fin; el uso se cierra una sola vez', async () => {
    const response = await POST(request())
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toContain(TIPO_NDJSON)
    const eventos = await leer(response)
    expect(eventos[0]).toEqual({ tipo: 'inicio', total: 8 })
    const delStream = eventos.filter((e) => e.tipo === 'pregunta') as Extract<EventoDeGeneracion, { tipo: 'pregunta' }>[]
    expect(delStream).toHaveLength(8)
    expect(delStream.map((e) => e.indice).sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    expect(new Set(delStream.map((e) => e.id)).size).toBe(8)
    expect(eventos.at(-1)).toEqual({ tipo: 'fin', recibidas: 8, faltan: 0 })
    // Dos lotes (4/4) en paralelo; la fila de uso es una.
    expect(generateObject).toHaveBeenCalledTimes(2)
    expect(guardFinish).toHaveBeenCalledTimes(1)
    expect(guardFail).not.toHaveBeenCalled()
  })

  it('un lote caído: llegan las demás, hay un aviso y fin.faltan > 0', async () => {
    generateObject.mockImplementation(async (args: { schemaDescription: string; prompt: string }) => {
      const temas = String(args.prompt).split('ÚNICO ALCANCE DEL CUESTIONARIO:\n')[1]?.split('\n\n')[0] ?? ''
      if (temas.includes('Funciones')) throw new Error('Claude caído')
      return { object: { questions: preguntas(cantidadPedida(args)) }, usage: undefined }
    })
    const eventos = await leer(await POST(request()))
    const fin = eventos.at(-1)
    expect(fin).toMatchObject({ tipo: 'fin' })
    expect((fin as { faltan: number }).faltan).toBeGreaterThan(0)
    expect(eventos.some((e) => e.tipo === 'aviso')).toBe(true)
    expect(eventos.filter((e) => e.tipo === 'pregunta').length).toBe((fin as { recibidas: number }).recibidas)
    expect(guardFinish).toHaveBeenCalledTimes(1)
  })

  it('si cae todo: una línea de error y la fila queda fallida', async () => {
    generateObject.mockRejectedValue(new Error('todo caído'))
    const response = await POST(request())
    expect(response.status).toBe(200)
    const eventos = await leer(response)
    expect(eventos.at(-1)).toMatchObject({ tipo: 'error', status: 502 })
    expect(eventos.some((e) => e.tipo === 'pregunta')).toBe(false)
    expect(guardFail).toHaveBeenCalledTimes(1)
  })

  it('el modo mixto sale en una sola llamada', async () => {
    const eventos = await leer(await POST(request({ mode: 'mixto', questionCount: 6 })))
    expect(eventos.filter((e) => e.tipo === 'pregunta')).toHaveLength(6)
    expect(eventos.at(-1)).toEqual({ tipo: 'fin', recibidas: 6, faltan: 0 })
  })

  it('los errores antes de empezar siguen siendo JSON con su status', async () => {
    const malo = await POST(request({ questionCount: 99 }))
    expect(malo.status).toBe(400)
    expect(malo.headers.get('content-type')).toContain('application/json')

    getViewer.mockResolvedValue({ id: 'd1', role: 'DOCENTE', isGuest: false, displayName: 'D', email: 'd@x.com' })
    bloqueoParaGenerar.mockResolvedValue(Response.json({ questions: [], error: 'Tu plan venció.', plan: { motivo: 'vencido' } }, { status: 402 }))
    const plan = await POST(request())
    expect(plan.status).toBe(402)
    expect(plan.headers.get('content-type')).toContain('application/json')
    expect(await plan.json()).toMatchObject({ plan: { motivo: 'vencido' } })

    bloqueoParaGenerar.mockResolvedValue(null)
    guardAiCall.mockResolvedValue({ ok: false, response: Response.json({ questions: [], error: 'tope' }, { status: 429 }) })
    expect((await POST(request())).status).toBe(429)
  })
})

describe('POST ndjson · cierre del uso', () => {
  const guardCon = (extra: Record<string, unknown>) => ({
    ok: true,
    viewer: { id: 'u1', role: 'ALUMNO', isGuest: false, displayName: 'A', email: 'a@b.c' },
    actor: 'alumno',
    finish: guardFinish,
    fail: guardFail,
    ...extra,
  })

  it('si algo se rompe después de gastar, se cierra con lo gastado y no se marca fallida', async () => {
    generateObject.mockImplementation(async (args: { schemaDescription: string }) => ({
      object: { questions: preguntas(cantidadPedida(args)) },
      usage: { inputTokens: 100, outputTokens: 50 },
    }))
    guardAiCall.mockResolvedValue(guardCon({ anotarGeneracion: vi.fn().mockRejectedValue(new Error('base caída')) }))
    const eventos = await leer(await POST(request()))
    expect(eventos.at(-1)).toMatchObject({ tipo: 'error', status: 502 })
    expect(guardFinish).toHaveBeenCalledTimes(1)
    expect(guardFail).not.toHaveBeenCalled()
  })

  it('si finish mismo falla, la fila se marca fallida y finish no se repite', async () => {
    guardFinish.mockRejectedValueOnce(new Error('finish roto'))
    const eventos = await leer(await POST(request()))
    expect(eventos.at(-1)).toMatchObject({ tipo: 'error' })
    expect(guardFinish).toHaveBeenCalledTimes(1)
    expect(guardFail).toHaveBeenCalledTimes(1)
  })
})

describe('CC1 · el uso de «Me preparo solo» se cuenta al salir la primera pregunta', () => {
  const pedido = { teacherProgramId: 57, autodidactaTipo: 'practica' }
  beforeEach(() => {
    getViewer.mockResolvedValue({ id: 'sofia', role: 'ALUMNO', isGuest: false, displayName: 'S', email: null })
    accesoParaGenerar.mockResolvedValue({ personal: true, ajena: false, acceso: { pase: null, quedan: { diagnostico: 2, practica: 2, simulacro: 0 } } })
    registrarUso.mockResolvedValue(undefined)
  })

  it('el stream completo cuenta una sola vez', async () => {
    const eventos = await leer(await POST(request(pedido)))
    expect(eventos.filter((e) => e.tipo === 'pregunta')).toHaveLength(8)
    expect(registrarUso).toHaveBeenCalledTimes(1)
    expect(registrarUso).toHaveBeenCalledWith('sofia', 57, 'practica')
  })

  it('un corte después de la primera pregunta cuenta 1', async () => {
    guardFinish.mockRejectedValueOnce(new Error('se cortó'))
    const eventos = await leer(await POST(request(pedido)))
    expect(eventos.some((e) => e.tipo === 'pregunta')).toBe(true)
    expect(eventos.at(-1)).toMatchObject({ tipo: 'error' })
    expect(registrarUso).toHaveBeenCalledTimes(1)
  })

  it('un corte antes de la primera pregunta cuenta 0', async () => {
    generateObject.mockRejectedValue(new Error('la IA se cayó'))
    const eventos = await leer(await POST(request(pedido)))
    expect(eventos.some((e) => e.tipo === 'pregunta')).toBe(false)
    expect(registrarUso).not.toHaveBeenCalled()
  })

  it('si el insert del uso falla (también el reintento), el stream igual cierra con fin y el fallo se captura', async () => {
    registrarUso.mockRejectedValue(new Error('insert caído'))
    const eventos = await leer(await POST(request(pedido)))
    expect(eventos.filter((e) => e.tipo === 'pregunta')).toHaveLength(8)
    expect(eventos.at(-1)).toEqual({ tipo: 'fin', recibidas: 8, faltan: 0 })
    expect(registrarUso).toHaveBeenCalledTimes(2)
    expect(captureRouteFailure).toHaveBeenCalledWith(expect.any(Error), { endpoint: '/api/generate-quiz', operation: 'registrar_uso_stream' })
  })

  it('si el primer intento falla y el reintento anda, cuenta una vez sin ruido', async () => {
    registrarUso.mockRejectedValueOnce(new Error('transitorio')).mockResolvedValue(undefined)
    const eventos = await leer(await POST(request(pedido)))
    expect(eventos.at(-1)).toMatchObject({ tipo: 'fin' })
    expect(captureRouteFailure).not.toHaveBeenCalled()
  })

  it('la respuesta JSON cuenta como siempre: una vez, al entregar', async () => {
    const r = await POST(request(pedido, null))
    expect((await r.json()).questions).toHaveLength(8)
    expect(registrarUso).toHaveBeenCalledTimes(1)
  })
})

// CQ1 (D2): el diagnóstico no cuenta al salir la primera pregunta: el `inicio` trae un cobro firmado y se descuenta al responder.
describe('CQ1 · el diagnóstico en streaming trae el cobro y no anota el uso', () => {
  const pedido = { teacherProgramId: 57, autodidactaTipo: 'diagnostico' }
  beforeEach(() => {
    getViewer.mockResolvedValue({ id: 'sofia', role: 'ALUMNO', isGuest: false, displayName: 'S', email: null })
    accesoParaGenerar.mockResolvedValue({ personal: true, ajena: false, acceso: { pase: null, quedan: { diagnostico: 2, practica: 2, simulacro: 0 } } })
    registrarUso.mockResolvedValue(undefined)
  })

  it('el stream completo no anota nada; el inicio lleva el cobro firmado para ese usuario y esa materia', async () => {
    const eventos = await leer(await POST(request(pedido)))
    expect(eventos.filter((e) => e.tipo === 'pregunta')).toHaveLength(8)
    expect(registrarUso).not.toHaveBeenCalled()
    const inicio = eventos.find((e) => e.tipo === 'inicio') as Extract<EventoDeGeneracion, { tipo: 'inicio' }>
    expect(inicio.cobro).toEqual({ emitidoEn: expect.any(Number), firma: expect.any(String) })
    expect(await cobroEsValido('sofia', 57, inicio.cobro)).toBe(true)
    expect(await cobroEsValido('otra', 57, inicio.cobro)).toBe(false)
    expect(eventos.filter((e) => e.tipo === 'pregunta').some((e) => JSON.stringify(e).includes('firma'))).toBe(false)
  })

  it('un corte antes de la primera pregunta no anota nada (y el cliente no abre el cuestionario)', async () => {
    generateObject.mockRejectedValue(new Error('la IA se cayó'))
    const eventos = await leer(await POST(request(pedido)))
    expect(eventos.some((e) => e.tipo === 'pregunta')).toBe(false)
    expect(eventos.at(-1)).toMatchObject({ tipo: 'error' })
    expect(registrarUso).not.toHaveBeenCalled()
  })

  it('un corte después de la primera pregunta tampoco anota: se cobra al responder', async () => {
    guardFinish.mockRejectedValueOnce(new Error('se cortó'))
    const eventos = await leer(await POST(request(pedido)))
    expect(eventos.some((e) => e.tipo === 'pregunta')).toBe(true)
    expect(registrarUso).not.toHaveBeenCalled()
  })

  it('la práctica no lleva cobro en el inicio (sigue contando al salir la primera pregunta)', async () => {
    const eventos = await leer(await POST(request({ ...pedido, autodidactaTipo: 'practica' })))
    expect(eventos.find((e) => e.tipo === 'inicio')).not.toHaveProperty('cobro')
    expect(registrarUso).toHaveBeenCalledTimes(1)
  })
})

describe('POST sin el encabezado', () => {
  it('responde { questions } como siempre, con una sola llamada al modelo', async () => {
    const response = await POST(request({ questionCount: 8 }, null))
    expect(response.headers.get('content-type')).toContain('application/json')
    const body = await response.json()
    expect(body.questions).toHaveLength(8)
    expect(generateObject).toHaveBeenCalledTimes(1)
  })

  it('un Accept de otro tipo tampoco activa el stream', async () => {
    const response = await POST(request({ questionCount: 3 }, 'application/json'))
    expect((await response.json()).questions).toHaveLength(3)
  })
})

describe('BA3 · la IA no responde (los dos proveedores caídos)', () => {
  const caida = () => new IaNoDisponibleError({ uso: 'generar_cuestionario', proveedor: 'google', modelo: 'gemini-3.1-flash-lite', respaldo: 'claude-haiku-5-5', causa: new Error('503') })

  it('el stream cierra con un error 503 con el código y el mensaje con el banco (docente)', async () => {
    guardAiCall.mockResolvedValue({ ok: true, viewer: { id: 'd1', role: 'DOCENTE', isGuest: false, displayName: 'D', email: 'd@b.c' }, actor: 'docente', finish: guardFinish, fail: guardFail })
    generateObject.mockRejectedValue(caida())
    const eventos = await leer(await POST(request()))
    expect(eventos.at(-1)).toEqual({
      tipo: 'error',
      mensaje: 'La IA no responde ahora; probá en unos minutos. Mientras tanto, podés armar la tarea con tu banco.',
      status: 503,
      codigo: 'ia_no_disponible',
    })
    expect(guardFail).toHaveBeenCalledTimes(1)
  })

  it('al alumno el stream no le ofrece el banco: el banco es del docente', async () => {
    generateObject.mockRejectedValue(caida())
    const eventos = await leer(await POST(request()))
    expect(eventos.at(-1)).toEqual({ tipo: 'error', mensaje: 'La IA no responde ahora; probá en unos minutos.', status: 503, codigo: 'ia_no_disponible' })
  })

  it('un error que no es de la IA sigue siendo el 502 de siempre', async () => {
    generateObject.mockRejectedValue(new Error('bug nuestro'))
    const eventos = await leer(await POST(request()))
    expect(eventos.at(-1)).toMatchObject({ tipo: 'error', status: 502 })
    expect((eventos.at(-1) as { codigo?: string }).codigo).toBeUndefined()
  })
})
