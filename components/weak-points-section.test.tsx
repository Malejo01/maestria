// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { WeakPointsSection } from './weak-points-section'
import { useAppStore } from '@/lib/store'
import type { WeakPoint } from '@/lib/types'

/**
 * LS144 · «Entrenar» arma un cuestionario corto desde un punto flojo. Un 4xx/5xx NO es un cuestionario: aunque el cuerpo
 * del error traiga algo con forma de preguntas, no se arranca nada y la persona vuelve al panel (el componente no tiene un aviso propio).
 */
vi.mock('next/link', () => ({ default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a> }))

const punto: WeakPoint = { topic: 't1', topicName: 'Fracciones', subject: 'Matemática de Prueba', count: 2, nivel: 'Primario', grado: '4to Grado' }
const pregunta = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: '¿1/2 + 1/2?', explanation: '1', options: ['0', '1', '2', '3'], correctAnswer: 1 }

let iniciar: ReturnType<typeof vi.fn>
beforeEach(() => {
  iniciar = vi.fn()
  act(() => useAppStore.setState({ startQuiz: iniciar as never, activeView: 'dashboard' }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function entrenar() {
  render(<WeakPointsSection weakPoints={[punto]} />)
  fireEvent.click(screen.getByText('Matemática de Prueba'))
  fireEvent.click(await screen.findByRole('button', { name: /Entrenar \(3 preguntas\)/ }))
}

describe('WeakPointsSection · LS144 · la respuesta tiene que estar bien antes de leerla', () => {
  it('con 200 y preguntas arranca el cuestionario (control)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ questions: [pregunta] }), { status: 200 })))
    await entrenar()
    await waitFor(() => expect(iniciar).toHaveBeenCalledTimes(1))
  })

  it('con un 500 cuyo cuerpo parece traer preguntas, NO arranca nada y vuelve al panel', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ questions: [pregunta], error: 'falló' }), { status: 500 })))
    await entrenar()
    await waitFor(() => expect(useAppStore.getState().activeView).toBe('dashboard'))
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    expect(iniciar).not.toHaveBeenCalled()
  })

  it('con un 500 que no es JSON (una página de error) vuelve al panel sin que cuente como un error de red', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>Bad gateway</html>', { status: 502 })))
    const consola = vi.spyOn(console, 'error').mockImplementation(() => {})
    await entrenar()
    await waitFor(() => expect(fetch).toHaveBeenCalled())
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    expect(iniciar).not.toHaveBeenCalled()
    expect(consola.mock.calls.some((c) => String(c[0]).includes('Error generating practice quiz'))).toBe(false)
    consola.mockRestore()
  })
})
