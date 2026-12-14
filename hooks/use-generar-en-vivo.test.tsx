// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { useGenerarEnVivo } from './use-generar-en-vivo'
import { ERROR_GENERICO_EN_VIVO } from '@/lib/generacion-en-vivo'
import { TIPO_NDJSON, codificarEvento, type EventoDeGeneracion } from '@/lib/stream-generacion'

/**
 * LS148 · El pedido de generación en vivo: lo que no es 2xx no es una generación, venga con el tipo de contenido que venga.
 * El contrato (lib/stream-generacion.ts) dice que un error ANTES del stream es JSON; un 5xx que traiga el tipo de stream
 * (un proxy, un cuerpo mal etiquetado) no puede dejar que sus «eventos» se tomen como preguntas.
 */
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const pregunta = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: '¿1/2 + 1/2?', explanation: 'Un entero.', options: ['0', '1', '2', '3'], correctAnswer: 1 }
const eventos: EventoDeGeneracion[] = [
  { tipo: 'inicio', total: 1 },
  { tipo: 'pregunta', id: 'q-1', indice: 0, pregunta: pregunta as never },
  { tipo: 'fin', recibidas: 1, faltan: 0 },
]
const stream = (status: number) => new Response(eventos.map(codificarEvento).join(''), { status, headers: { 'Content-Type': TIPO_NDJSON } })

async function generar() {
  const { result } = renderHook(() => useGenerarEnVivo())
  await act(async () => {
    await result.current.generar({ questionCount: 1 })
  })
  return result
}

describe('useGenerarEnVivo · LS148 · el status manda', () => {
  it('con 200 y el stream de eventos, deja las preguntas a la vista (control)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => stream(200)))
    const r = await generar()
    await waitFor(() => expect(r.current.preguntas).toHaveLength(1))
    expect(r.current.estado).not.toBe('error')
  })

  it('con un 500 que trae el tipo de stream, NO toma sus eventos como preguntas: cae al error de siempre', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => stream(500)))
    const r = await generar()
    expect(r.current.preguntas).toHaveLength(0)
    expect(r.current.estado).toBe('error')
    expect(r.current.error).toBe(ERROR_GENERICO_EN_VIVO)
  })

  it('un 402 de plan (JSON) sigue entregando el bloqueo, y un 500 JSON su mensaje', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'Llegaste al tope', codigo: 'limite' }), { status: 402, headers: { 'Content-Type': 'application/json' } })))
    const r = await generar()
    expect(r.current.error).toBe('Llegaste al tope')
    expect(r.current.bloqueo).toMatchObject({ codigo: 'limite' })
  })
})
