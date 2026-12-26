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

beforeEach(() => {
  toast.mockClear()
  iniciar.mockClear()
  quedan = 3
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
      const cuerpo =
        init?.method === 'POST'
          ? { ok: true, id: 9, classroomId: 4, config: { subject: 'Mate', subjectName: 'Mate', topics: [], mode: 'practico', questionTypes: [] }, restantes: quedan - 1 }
          : { disponible: true, restantes: quedan, motivo: null }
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
    await pedir()
    salir()
    await responder(conPreguntas())
    expect(document.querySelector('[data-anuncio]')!.textContent).toBe(T.tope)
    expect(screen.queryByRole('button')).toBeNull()
  })
})
