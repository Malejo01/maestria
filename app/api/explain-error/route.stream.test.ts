/**
 * AM2: la devolución a la vista. Con `Accept: text/plain` la ruta responde en pedazos y anota el
 * uso al terminar; sin eso, responde el JSON de siempre. `ai` está mockeado.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { generateText, streamText } from 'ai'
import { guardAiCall } from '@/lib/ai-guard'
import { getSession } from '@/lib/auth-session'
import { POST } from './route'
import { datosDeLaDevolucion, leerTextoEnVivo, pideStreaming } from './devolucion'

vi.mock('ai', () => ({ generateText: vi.fn(), streamText: vi.fn() }))
vi.mock('@ai-sdk/google', () => ({ createGoogleGenerativeAI: () => (modelId: string) => ({ modelId }) }))
vi.mock('@/lib/ai-guard', () => ({
  guardAiCall: vi.fn(),
  cerrarComoFallida: async (g: { fail: () => Promise<void> }) => {
    try {
      await g.fail()
    } catch {}
  },
}))
vi.mock('@/lib/auth-session', () => ({ getSession: vi.fn() }))

const streamTextMock = vi.mocked(streamText)
const generateTextMock = vi.mocked(generateText)
const guardAiCallMock = vi.mocked(guardAiCall)

const PEDAZOS = ['## 1. 🧠 ¿Por qué?\nElegiste ', 'el futuro ☀️.\n\n## 2. Paso a paso\n', '- Ya pasó.\n\n## 4. Tip\nMirá la tilde.']
const TEXTO = '## 1. ¿Por qué?\nElegiste el futuro.\n\n## 2. Paso a paso\n- Ya pasó.\n\n## 4. Tip\nMirá la tilde.'

const finish = vi.fn()
const fail = vi.fn()

function pedido(encabezados: Record<string, string> = { Accept: 'text/plain' }, nivel = 'Secundario') {
  return new Request('http://localhost/api/explain-error', {
    method: 'POST',
    headers: encabezados,
    body: JSON.stringify({ question: '¿Tiempo?', questionType: 'multiple_choice', selectedText: 'Futuro', correctText: 'Pasado', subject: 'Lengua', nivel, grado: '4to Año' }),
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  guardAiCallMock.mockResolvedValue({ ok: true, viewer: { id: 'u1', isGuest: false } as never, actor: 'alumno', finish, fail } as never)
  vi.mocked(getSession).mockResolvedValue(null as never)
  generateTextMock.mockResolvedValue({ text: TEXTO, usage: { inputTokens: 1, outputTokens: 1 } } as never)
  streamTextMock.mockImplementation(((args: { onFinish?: (e: unknown) => Promise<void> }) => ({
    textStream: (async function* () {
      for (const p of PEDAZOS) yield p
      await args.onFinish?.({ usage: { inputTokens: 7, outputTokens: 9 } })
    })(),
    toTextStreamResponse: () => new Response('crudo'),
  })) as never)
})

describe('POST /api/explain-error · en streaming', () => {
  it('con Accept: text/plain llega en pedazos y sin emojis fuera de Primario', async () => {
    const res = await POST(pedido())
    expect(res.headers.get('content-type')).toMatch(/text\/plain/)
    const vistos: string[] = []
    const todo = await leerTextoEnVivo(res, (a) => vistos.push(a))
    expect(todo).toBe(TEXTO)
    expect(vistos.length).toBeGreaterThanOrEqual(2)
    expect(vistos[0].length).toBeLessThan(TEXTO.length)
    expect(generateTextMock).not.toHaveBeenCalled()
  })

  it('el uso se anota al terminar (onFinish) y no antes del primer pedazo', async () => {
    const res = await POST(pedido())
    expect(finish).not.toHaveBeenCalled()
    await res.text()
    expect(finish).toHaveBeenCalledWith({ inputTokens: 7, outputTokens: 9 })
    expect(fail).not.toHaveBeenCalled()
  })

  it('LS259: si finish lanza en onFinish, la fila se marca como fallida y el stream termina igual', async () => {
    finish.mockRejectedValueOnce(new Error('usage roto'))
    const res = await POST(pedido())
    await res.text()
    expect(fail).toHaveBeenCalledTimes(1)
  })

  const conAbort = (steps: unknown[]) =>
    streamTextMock.mockImplementation(((args: { onAbort?: (e: unknown) => Promise<void> }) => ({
      textStream: (async function* () {
        await args.onAbort?.({ steps })
      })(),
      toTextStreamResponse: () => new Response(''),
    })) as never)

  it('LS260: onAbort con tokens: si finish lanza, fail una vez y no se propaga nada', async () => {
    conAbort([{ usage: { inputTokens: 3, outputTokens: 4 } }])
    finish.mockRejectedValueOnce(new Error('usage roto'))
    const res = await POST(pedido())
    await expect(res.text()).resolves.toBeDefined()
    expect(finish).toHaveBeenCalledTimes(1)
    expect(fail).toHaveBeenCalledTimes(1)
  })

  it('LS260: onAbort sin tokens: si fail lanza, se reintenta el cierre y no se propaga nada', async () => {
    conAbort([])
    fail.mockRejectedValueOnce(new Error('base caída'))
    const res = await POST(pedido())
    await expect(res.text()).resolves.toBeDefined()
    expect(finish).not.toHaveBeenCalled()
    expect(fail).toHaveBeenCalledTimes(2)
  })

  it('un error del modelo marca la fila como fallida', async () => {
    streamTextMock.mockImplementation(((args: { onError?: (e: unknown) => Promise<void> }) => ({
      textStream: (async function* () {
        await args.onError?.({ error: new Error('503') })
      })(),
      toTextStreamResponse: () => new Response(''),
    })) as never)
    await (await POST(pedido())).text()
    expect(fail).toHaveBeenCalled()
    expect(finish).not.toHaveBeenCalled()
  })

  it('Primario conserva los emojis: sale el stream del SDK tal cual', async () => {
    const res = await POST(pedido({ Accept: 'text/plain' }, 'Primario'))
    expect(await res.text()).toBe('crudo')
  })

  it('el parámetro ?stream=1 también lo pide', async () => {
    const req = new Request('http://localhost/api/explain-error?stream=1', {
      method: 'POST',
      body: JSON.stringify({ question: '¿?', questionType: 'multiple_choice', selectedText: 'a', correctText: 'b', nivel: 'Secundario', grado: '1' }),
    })
    expect(pideStreaming(req)).toBe(true)
    await (await POST(req)).text()
    expect(streamTextMock).toHaveBeenCalled()
  })
})

describe('POST /api/explain-error · sin streaming', () => {
  it('responde el JSON de siempre', async () => {
    const res = await POST(pedido({ Accept: 'application/json' }))
    const data = await res.json()
    expect(data.explanation).toBe(TEXTO)
    expect(data.misconceptionType).toBe('Elegiste el futuro.')
    expect(data.tipText).toBe('Mirá la tilde.')
    expect(streamTextMock).not.toHaveBeenCalled()
    expect(finish).toHaveBeenCalledTimes(1)
  })

  it('sin Accept tampoco hay streaming', async () => {
    expect(pideStreaming(pedido({}))).toBe(false)
    expect(pideStreaming(pedido({ Accept: '*/*' }))).toBe(false)
  })
})

describe('POST /api/explain-error · el alumno corta el stream', () => {
  function modeloInfinito() {
    const estado = { soltado: false, onAbort: undefined as undefined | ((e: unknown) => Promise<void>), signal: undefined as AbortSignal | undefined }
    streamTextMock.mockImplementation(((args: { onAbort?: (e: unknown) => Promise<void>; abortSignal?: AbortSignal }) => {
      estado.onAbort = args.onAbort
      estado.signal = args.abortSignal
      return {
        textStream: (async function* () {
          try {
            for (;;) {
              yield 'más texto '
              await new Promise((r) => setTimeout(r, 1)) // ritmo del flujo simulado, no una espera del test
            }
          } finally {
            estado.soltado = true
          }
        })(),
        toTextStreamResponse: () => new Response(''),
      }
    }) as never)
    return estado
  }

  it('pasa la señal del pedido, corta la lectura y cierra la fila', async () => {
    const estado = modeloInfinito()
    const control = new AbortController()
    const req = new Request('http://localhost/api/explain-error', {
      method: 'POST',
      headers: { Accept: 'text/plain' },
      signal: control.signal,
      body: JSON.stringify({ question: '¿?', questionType: 'multiple_choice', selectedText: 'a', correctText: 'b', nivel: 'Secundario', grado: '1' }),
    })
    const res = await POST(req)
    expect(estado.signal).toBe(req.signal)
    const lector = res.body!.getReader()
    expect((await lector.read()).done).toBe(false)
    await lector.cancel()
    await vi.waitFor(() => expect(estado.soltado).toBe(true))
    // El SDK avisa el corte: sin tokens medidos, la fila queda como fallida (no «pending»).
    await estado.onAbort!({ steps: [] })
    expect(fail).toHaveBeenCalledTimes(1)
    expect(finish).not.toHaveBeenCalled()
  })

  it('si el SDK trae lo usado hasta el corte, la fila se cierra con eso', async () => {
    const estado = modeloInfinito()
    const res = await POST(pedido())
    await res.body!.getReader().cancel()
    await estado.onAbort!({ steps: [{ usage: { inputTokens: 5, outputTokens: 2 } }] })
    expect(finish).toHaveBeenCalledWith({ inputTokens: 5, outputTokens: 2, totalTokens: 7 })
    expect(fail).not.toHaveBeenCalled()
  })
})

describe('datosDeLaDevolucion', () => {
  it('saca el tipo de confusión y el apunte del texto entero', () => {
    expect(datosDeLaDevolucion(TEXTO)).toEqual({ misconceptionType: 'Elegiste el futuro.', tipText: 'Mirá la tilde.' })
  })
  it('sin secciones, valores por defecto', () => {
    expect(datosDeLaDevolucion('Hola')).toEqual({ misconceptionType: 'Confusión conceptual', tipText: 'Hola' })
  })
})
