// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { PracticaExtra } from './practica-extra'
import { useAppStore } from '@/lib/store'
import { PRACTICA_EXTRA as T } from '@/lib/textos'

/** EQC1.11 · La práctica extra: la respuesta tardía no reabre nada, y «quedan N» baja apenas la reserva sale bien. */
const toast = vi.hoisted(() => vi.fn())
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }))

const startQuizReal = useAppStore.getState().startQuiz
const iniciar = vi.fn()
let responder: (r: Response | Error) => Promise<void>
let quedan = 3
/** Lo que contesta la lectura del estado (cambia después de reservar, como en el servidor). */
let lectura: { disponible: boolean; restantes: number; motivo: string | null }
/** Con un texto, la reserva se rechaza con 403. */
let rechazo: string | null = null
/** Lo que la reserva cambia además de la cuenta del día (el tope del mes). */
let alReservar: Partial<typeof lectura> = {}

beforeEach(() => {
  toast.mockClear()
  iniciar.mockClear()
  quedan = 3
  rechazo = null
  alReservar = {}
  lectura = { disponible: true, restantes: 3, motivo: null }
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      if (url === '/api/generate-quiz') {
        return new Promise<Response>((ok, mal) => {
          responder = async (r) => {
            await act(async () => {
              if (r instanceof Error) mal(r)
              else ok(r)
              await new Promise((s) => setTimeout(s, 0))
            })
          }
        })
      }
      if (init?.method === 'POST' && rechazo) {
        return Promise.resolve(new Response(JSON.stringify({ error: rechazo }), { status: 403 }))
      }
      if (init?.method === 'POST') {
        const restantes = quedan - 1
        lectura = { disponible: restantes > 0, restantes, motivo: restantes > 0 ? null : 'tope', ...alReservar }
      }
      const cuerpo =
        init?.method === 'POST'
          ? { ok: true, id: 9, classroomId: 4, config: { subject: 'Mate', subjectName: 'Mate', topics: [], mode: 'practico', questionTypes: [] }, restantes: quedan - 1 }
          : lectura
      return Promise.resolve(new Response(JSON.stringify(cuerpo), { status: 200 }))
    }),
  )
  act(() => useAppStore.setState({ startQuiz: iniciar as never }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  act(() => {
    useAppStore.getState().resetQuiz()
    useAppStore.setState({ startQuiz: startQuizReal })
  })
})

async function pedir() {
  render(<PracticaExtra asignacionId={5} />)
  fireEvent.click(await screen.findByRole('button', { name: T.boton }))
  await waitFor(() => expect(useAppStore.getState().activeView).toBe('loading'))
}
const salir = () => act(() => useAppStore.getState().setActiveView('dashboard'))
const conPreguntas = () => new Response(JSON.stringify({ questions: [{ id: 'q1' }] }), { status: 200 })
const texto = () => document.body.textContent ?? ''

describe('PracticaExtra · EQC1.11 · respuesta tardía', () => {
  it('si salió, las preguntas que llegan no abren el cuestionario', async () => {
    await pedir()
    salir()
    await responder(conPreguntas())
    expect(iniciar).not.toHaveBeenCalled()
    expect(useAppStore.getState().activeView).toBe('dashboard')
  })

  it('si salió, una falla que llega tarde no lo devuelve a los resultados ni avisa', async () => {
    await pedir()
    salir()
    await responder(new TypeError('Failed to fetch'))
    expect(useAppStore.getState().activeView).toBe('dashboard')
    expect(toast).not.toHaveBeenCalled()
  })

  it('si no salió, el cuestionario se abre', async () => {
    await pedir()
    await responder(conPreguntas())
    expect(iniciar).toHaveBeenCalledTimes(1)
  })
})

describe('PracticaExtra · EQC1.11 · «quedan N» después de reservar', () => {
  it('baja apenas la reserva sale bien, y la respuesta descartada no lo devuelve', async () => {
    await pedir()
    expect(texto()).toContain(T.quedan(2))
    salir()
    await responder(conPreguntas())
    expect(texto()).toContain(T.quedan(2))
  })

  it('cuando sí se abre no se resta dos veces', async () => {
    await pedir()
    await responder(conPreguntas())
    expect(texto()).toContain(T.quedan(2))
  })

  it('si era la última y se descartó, queda el aviso del tope y no un botón con «Te quedan 0»', async () => {
    quedan = 1
    lectura.restantes = 1
    await pedir()
    salir()
    await responder(conPreguntas())
    expect(document.querySelector('[data-anuncio]')!.textContent).toBe(T.tope)
    expect(screen.queryByRole('button')).toBeNull()
  })
})

describe('PracticaExtra · EQC1.12 · cuando no se puede armar', () => {
  it.each(['dashboard', 'results'] as const)('si falla, vuelve a la pantalla de donde salió (%s)', async (desde) => {
    act(() => useAppStore.getState().setActiveView(desde))
    await pedir()
    await responder(new Response('{}', { status: 502 }))
    expect(useAppStore.getState().activeView).toBe(desde)
    expect(toast).toHaveBeenCalledTimes(1)
  })

  it.each(['dashboard', 'results'] as const)('sin conexión, también (%s)', async (desde) => {
    act(() => useAppStore.getState().setActiveView(desde))
    await pedir()
    await responder(new TypeError('Failed to fetch'))
    expect(useAppStore.getState().activeView).toBe(desde)
  })

  it('si la reserva gastó la última del mes, lo dice en lugar de «Te quedan 2 por hoy»', async () => {
    alReservar = { disponible: false, motivo: 'topeMes' }
    await pedir()
    await responder(new Response('{}', { status: 502 }))
    await waitFor(() => expect(document.querySelector('[data-anuncio]')!.textContent).toBe(T.topeMes))
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('EQC1.14 · si era la última del día y también la del mes, no promete «mañana»', async () => {
    quedan = 1
    lectura.restantes = 1
    alReservar = { motivo: 'topeMes' }
    await pedir()
    salir()
    await responder(conPreguntas())
    await waitFor(() => expect(document.querySelector('[data-anuncio]')!.textContent).toBe(T.topeMes))
  })

  it('si el servidor no la deja (tope del mes gastado en otro lado), dice por qué y no «Probá de nuevo»', async () => {
    rechazo = T.noDisponible
    render(<PracticaExtra asignacionId={5} />)
    const boton = await screen.findByRole('button', { name: T.boton })
    lectura = { disponible: false, restantes: 2, motivo: 'topeMes' }
    fireEvent.click(boton)
    await waitFor(() => expect(document.querySelector('[data-anuncio]')!.textContent).toBe(T.topeMes))
    expect(toast).not.toHaveBeenCalledWith(expect.objectContaining({ description: T.falloDetalle }))
  })
})
