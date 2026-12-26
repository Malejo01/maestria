import { afterEach, describe, expect, it, vi } from 'vitest'
import { enviarLatido } from './latido-en-vivo'

afterEach(() => vi.unstubAllGlobals())

describe('enviarLatido (AO1)', () => {
  it('manda el aviso a su endpoint; al abrir no lleva respuesta', () => {
    const f = vi.fn(async () => new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', f)
    enviarLatido(7, 'q1', 'abre', { type: 'multiple_choice', value: 1 })
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/student/en-vivo')
    expect(JSON.parse(init.body as string)).toEqual({ assignmentId: 7, questionId: 'q1', evento: 'abre' })
  })

  it('al responder lleva lo elegido', () => {
    const f = vi.fn(async () => new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', f)
    enviarLatido(7, 'q1', 'responde', { type: 'multiple_choice', value: 1 })
    expect(JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string).seleccion).toEqual({ type: 'multiple_choice', value: 1 })
  })

  it('sin tarea no manda nada; si el fetch falla, no explota', async () => {
    const f = vi.fn(async () => {
      throw new Error('sin red')
    })
    vi.stubGlobal('fetch', f)
    enviarLatido(undefined, 'q1', 'abre')
    expect(f).not.toHaveBeenCalled()
    expect(() => enviarLatido(7, 'q1', 'abre')).not.toThrow()
    await Promise.resolve()
  })
})

describe('enviarLatido · de quién es la pantalla (EQC6.1)', () => {
  it('lo manda cuando la pestaña sabe quién es', () => {
    const f = vi.fn(async () => new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', f)
    vi.stubGlobal('window', { sessionStorage: { getItem: () => 'ana' } })
    enviarLatido(7, 'q1', 'abre')
    expect(JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string).duenio).toBe('ana')
  })
})

describe('enviarLatido · el dueño de la tarea (EQC6.2)', () => {
  it('el que dio el servidor al abrirla manda sobre lo que la pestaña recuerda', () => {
    const f = vi.fn(async () => new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', f)
    vi.stubGlobal('window', { sessionStorage: { getItem: () => 'beto' } })
    enviarLatido(7, 'q1', 'abre', undefined, 'ana')
    expect(JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string).duenio).toBe('ana')
  })
})
