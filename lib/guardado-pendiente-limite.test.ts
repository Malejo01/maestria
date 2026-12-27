import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enviarPendiente, type Pendiente } from './guardado-pendiente'

/** EQD3.1 · El envío no se queda esperando para siempre: a los 20 s cuenta como sin conexión. */
const pendiente: Pendiente = { clientAttemptId: 'intento-1', cuerpo: { clientAttemptId: 'intento-1' }, creadoEl: '2026-12-27T15:00:00.000Z' }
/** Como el `fetch` de verdad: no vuelve, salvo que lo corten. */
const colgado = ((_: unknown, init?: RequestInit) =>
  new Promise<Response>((_, rechazar) => {
    init?.signal?.addEventListener('abort', () => rechazar(new DOMException('Aborted', 'AbortError')))
  })) as typeof fetch

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('enviarPendiente · límite de 20 s (EQD3.1)', () => {
  it('a los 20 s corta y pide reintentar', async () => {
    let desenlace: unknown
    void enviarPendiente(colgado, pendiente).then((d) => (desenlace = d))
    await vi.advanceTimersByTimeAsync(19_999)
    expect(desenlace).toBeUndefined()
    await vi.advanceTimersByTimeAsync(1)
    expect(desenlace).toEqual({ tipo: 'reintentar' })
  })

  it('si contesta antes, no queda ningún temporizador', async () => {
    await enviarPendiente((async () => new Response('{"quizAttemptId":3}', { status: 200 })) as typeof fetch, pendiente)
    expect(vi.getTimerCount()).toBe(0)
  })
})
