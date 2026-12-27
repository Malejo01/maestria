// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { WeakPointsSection } from './weak-points-section'
import { useAppStore } from '@/lib/store'

/** EQC1.11 · La práctica de los errores: si se salió mientras se armaba, la respuesta que llega tarde no reabre nada. */
const puntos = [{ topic: 't1', topicName: 'Sumas', subject: 'Matemática', count: 2 }]
const startQuizReal = useAppStore.getState().startQuiz
const iniciar = vi.fn()
let responder: (r: Response | Error) => Promise<void>

beforeEach(() => {
  iniciar.mockClear()
  vi.stubGlobal(
    'fetch',
    vi.fn(
      () =>
        new Promise<Response>((ok, mal) => {
          responder = async (r) => {
            await act(async () => {
              if (r instanceof Error) mal(r)
              else ok(r)
              await new Promise((s) => setTimeout(s, 0))
            })
          }
        }),
    ),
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
  render(<WeakPointsSection weakPoints={puntos} />)
  fireEvent.click(screen.getByRole('button', { name: 'Ver Matemática' }))
  fireEvent.click(await screen.findByRole('button', { name: /Entrenar \(3 preguntas\)/ }))
  expect(useAppStore.getState().activeView).toBe('loading')
}
const salir = () => act(() => useAppStore.getState().setActiveView('dashboard'))
const conPreguntas = () => new Response(JSON.stringify({ questions: [{ id: 'q1' }] }), { status: 200 })

describe('WeakPointsSection · EQC1.11 · respuesta tardía', () => {
  it('si salió, las preguntas que llegan no abren el cuestionario', async () => {
    await pedir()
    salir()
    await responder(conPreguntas())
    expect(iniciar).not.toHaveBeenCalled()
    expect(useAppStore.getState().activeView).toBe('dashboard')
  })

  it('si salió, una falla que llega tarde no reabre el diálogo con el aviso', async () => {
    await pedir()
    salir()
    await responder(new TypeError('Failed to fetch'))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('si no salió, el cuestionario se abre', async () => {
    await pedir()
    await responder(conPreguntas())
    expect(iniciar).toHaveBeenCalledTimes(1)
  })
})
