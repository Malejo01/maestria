// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/** CC1 · «Me preparo solo»: pide el stream y abre el cuestionario con la primera pregunta verificada. */
const { pedirJson, startQuiz, agregarPreguntas, ajustarTotal, setActiveView } = vi.hoisted(() => ({
  pedirJson: vi.fn(),
  startQuiz: vi.fn(),
  agregarPreguntas: vi.fn(() => true),
  ajustarTotal: vi.fn(),
  setActiveView: vi.fn(),
}))
vi.mock('@/components/quiz-borrador', () => ({ BorradorDePractica: () => null }))
vi.mock('@/components/autodidacta/borrador-del-trabajo-practico', () => ({ BorradorDelTrabajoPractico: () => null }))
vi.mock('next/navigation', () => ({ useParams: () => ({ id: '57' }), useRouter: () => ({ push: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: 'ALUMNO' } } }) }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))
vi.mock('@/lib/store', () => ({ useAppStore: () => ({ startQuiz, agregarPreguntas, ajustarTotal, setActiveView }) }))
vi.mock('@/components/alumno/repasar-hoy', () => ({ RepasarHoy: () => null }))
vi.mock('@/components/alumno/cambiar-fecha-del-examen', () => ({ CambiarFechaDelExamen: () => null }))
vi.mock('@/components/alumno/pase-con-codigo', () => ({ PaseConCodigo: () => null }))
vi.mock('@/components/autodidacta/compartir-con-profe', () => ({ CompartirConProfe: () => null }))
vi.mock('@/components/autodidacta/compartir-con-el-docente', () => ({ LUGAR_DE_LA_TARJETA_DEL_CURSO: 'lugar-de-la-tarjeta-del-curso', CompartirConElDocente: () => null }))
vi.mock('@/components/autodidacta/encuesta', () => ({ Encuesta: () => null }))

import MateriaAutodidactaPage from './page'
import { AUTODIDACTA as T } from '@/lib/textos'
import { TIPO_NDJSON, codificarEvento, type EventoDeGeneracion } from '@/lib/stream-generacion'

const materia = {
  id: 57, nombre: 'Didáctica de la Matemática', fechaExamen: null,
  unidades: [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Fracciones' }] }],
  area: null, nivel: 'Superior', hizoDiagnostico: false, practicas: 0, estados: [], plan: [],
  acceso: { pase: null, quedan: { diagnostico: 2, practica: 2, simulacro: 0 } }, precioPase: 6000,
}
const q = (id: string) => ({ id, type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: id, explanation: 'x', options: ['a', 'b'], correctAnswer: 0 })
const pregunta = (id: string, indice: number): EventoDeGeneracion => ({ tipo: 'pregunta', id: `q-${id}`, indice, pregunta: q(id) as never })

/** Una respuesta NDJSON: los eventos salen de a uno; el último pedazo recién llega al llamar `soltar()`. */
function stream(inicial: EventoDeGeneracion[], resto: EventoDeGeneracion[] = []) {
  const cod = new TextEncoder()
  let soltar!: () => void
  const cola = new Promise<void>((r) => (soltar = r))
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      c.enqueue(cod.encode(inicial.map(codificarEvento).join('')))
    },
    async pull(c) {
      await cola
      if (resto.length) c.enqueue(cod.encode(resto.map(codificarEvento).join('')))
      c.close()
    },
  })
  return { soltar, res: { ok: true, status: 200, headers: new Headers({ 'content-type': `${TIPO_NDJSON}; charset=utf-8` }), body } }
}
const diagnostico = async () => fireEvent.click(await screen.findByRole('button', { name: 'Hacer el diagnóstico' }))

beforeEach(() => {
  for (const f of [pedirJson, startQuiz, agregarPreguntas, ajustarTotal, setActiveView]) f.mockClear()
  pedirJson.mockResolvedValue({ data: materia })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('/autodidacta/[id] · CC1 · la primera pregunta por stream', () => {
  it('pide NDJSON y abre con la primera, sin esperar las demás', async () => {
    const s = stream([{ tipo: 'inicio', total: 5 }, pregunta('a', 0)], [pregunta('b', 1), { tipo: 'fin', recibidas: 2, faltan: 3 }])
    const fetchMock = vi.fn().mockResolvedValue(s.res)
    vi.stubGlobal('fetch', fetchMock)
    render(<MateriaAutodidactaPage />)
    await diagnostico()
    await waitFor(() => expect(startQuiz).toHaveBeenCalledTimes(1))
    expect(fetchMock.mock.calls[0][1].headers.Accept).toBe(TIPO_NDJSON)
    const [config, preguntas, opciones] = startQuiz.mock.calls[0] as unknown as [unknown, { id: string }[], { totalEsperado: number }]
    expect(preguntas.map((p) => p.id)).toEqual(['a'])
    expect(opciones.totalEsperado).toBe(5)
    expect(setActiveView).toHaveBeenCalledWith('quiz')
    // Las demás todavía no llegaron: ni se sumó nada ni se cerró el total.
    expect(agregarPreguntas).not.toHaveBeenCalled()
    expect(ajustarTotal).not.toHaveBeenCalled()

    s.soltar()
    await waitFor(() => expect(ajustarTotal).toHaveBeenCalledTimes(1))
    expect(agregarPreguntas.mock.calls.map((c) => ((c as unknown as [unknown, { id: string }[]])[1])[0].id)).toEqual(['b'])
    // Se suma y se ajusta sobre el mismo cuestionario que se abrió.
    expect((agregarPreguntas.mock.calls[0] as unknown[])[0]).toBe(config)
    expect(ajustarTotal.mock.calls[0][0]).toBe(config)
  })

  it('pasa al store cómo abortar el pedido: al abandonar el cuestionario el fetch se corta', async () => {
    const s = stream([{ tipo: 'inicio', total: 5 }, pregunta('a', 0)])
    const fetchMock = vi.fn().mockResolvedValue(s.res)
    vi.stubGlobal('fetch', fetchMock)
    render(<MateriaAutodidactaPage />)
    await diagnostico()
    await waitFor(() => expect(startQuiz).toHaveBeenCalled())
    const signal = fetchMock.mock.calls[0][1].signal as AbortSignal
    expect(signal.aborted).toBe(false)
    ;(startQuiz.mock.calls[0][2] as { alAbandonar: () => void }).alAbandonar()
    expect(signal.aborted).toBe(true)
  })

  it('si el stream se corta tras la primera, el total se ajusta igual (termina con las que llegaron)', async () => {
    const cod = new TextEncoder()
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(cod.encode([{ tipo: 'inicio', total: 5 } as EventoDeGeneracion, pregunta('a', 0)].map(codificarEvento).join('')))
      },
      pull(c) {
        c.error(new Error('corte'))
      },
    })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, headers: new Headers({ 'content-type': TIPO_NDJSON }), body }))
    render(<MateriaAutodidactaPage />)
    await diagnostico()
    await waitFor(() => expect(startQuiz).toHaveBeenCalled())
    await waitFor(() => expect(ajustarTotal).toHaveBeenCalled())
  })

  it('con 0 preguntas (el stream cierra con error) sale el error de siempre y no se abre nada', async () => {
    const s = stream([{ tipo: 'inicio', total: 5 }, { tipo: 'error', mensaje: 'No pudimos armarlo ahora', status: 502 }])
    s.soltar()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(s.res))
    render(<MateriaAutodidactaPage />)
    await diagnostico()
    expect(await screen.findByText('No pudimos armarlo ahora')).toBeTruthy()
    expect(startQuiz).not.toHaveBeenCalled()
  })

  it('con 0 preguntas y sin mensaje, el texto genérico', async () => {
    const s = stream([{ tipo: 'inicio', total: 5 }])
    s.soltar()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(s.res))
    render(<MateriaAutodidactaPage />)
    await diagnostico()
    expect(await screen.findByText(T.noSePudo)).toBeTruthy()
    expect(startQuiz).not.toHaveBeenCalled()
  })

  it('el 429 llega como JSON antes del stream y se maneja como hoy', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 429, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ error: 'Límite', rateLimited: true, retryAfterSeconds: 7200 }) }))
    render(<MateriaAutodidactaPage />)
    await diagnostico()
    const alerta = await screen.findByRole('alert')
    expect(alerta.textContent).toContain('2 horas')
    expect(startQuiz).not.toHaveBeenCalled()
  })

  it('una respuesta JSON de siempre (sin stream) abre con todas, como antes', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ questions: [q('a'), q('b')] }) }))
    render(<MateriaAutodidactaPage />)
    await diagnostico()
    await waitFor(() => expect(startQuiz).toHaveBeenCalledTimes(1))
    expect((startQuiz.mock.calls[0] as unknown[]).length).toBe(2)
    expect(agregarPreguntas).not.toHaveBeenCalled()
  })

  it('CQ1 · el cobro del inicio queda en la configuración del diagnóstico (para `/uso` y `resultados`)', async () => {
    const COBRO = { emitidoEn: 1_800_000_000_000, firma: 'firma-de-prueba' }
    const s = stream([{ tipo: 'inicio', total: 5, cobro: COBRO }, pregunta('a', 0)])
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(s.res))
    render(<MateriaAutodidactaPage />)
    await diagnostico()
    await waitFor(() => expect(startQuiz).toHaveBeenCalledTimes(1))
    const [config] = startQuiz.mock.calls[0] as unknown as [{ autodidacta: { tipo: string; cobro?: unknown } }]
    expect(config.autodidacta.tipo).toBe('diagnostico')
    expect(config.autodidacta.cobro).toEqual(COBRO)
  })

  it('CQ1 · con la respuesta JSON, el cobro también queda en la configuración', async () => {
    const COBRO = { emitidoEn: 1_800_000_000_000, firma: 'firma-de-prueba' }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ questions: [{ id: 'a', type: 'multiple_choice', topic: 't', topicName: 'T', question: 'a', explanation: 'x', options: ['a', 'b'], correctAnswer: 0 }], cobro: COBRO }), { status: 200, headers: { 'content-type': 'application/json' } })))
    render(<MateriaAutodidactaPage />)
    await diagnostico()
    await waitFor(() => expect(startQuiz).toHaveBeenCalledTimes(1))
    const [config] = startQuiz.mock.calls[0] as unknown as [{ autodidacta: { cobro?: unknown } }]
    expect(config.autodidacta.cobro).toEqual(COBRO)
  })
})
