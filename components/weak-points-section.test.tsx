// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { WeakPointsSection } from './weak-points-section'
import { ERRORES_QUE_SE_REPITEN as E, ETIQUETAS_ACCESIBLES } from '@/lib/textos'

/** LS336 · Si armar la práctica de «errores que se repiten» falla, el alumno ve por qué no pasó nada y el botón vuelve a andar. */
const puntos = [{ topic: 't1', topicName: 'Sumas', subject: 'Matemática', count: 2 }]

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('WeakPointsSection · práctica que no se arma', () => {
  it('un 500 deja un aviso (role=alert) en el diálogo y el botón de entrenar queda usable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'x' }), { status: 500 })))
    render(<WeakPointsSection weakPoints={puntos} />)
    fireEvent.click(screen.getByText('Matemática'))
    const boton = await screen.findByRole('button', { name: /Entrenar \(3 preguntas\)/ })
    fireEvent.click(boton)
    const aviso = await screen.findByRole('alert')
    expect(aviso.textContent).toContain(E.noSePudoArmar)
    await waitFor(() => expect((screen.getByRole('button', { name: /Entrenar \(3 preguntas\)/ }) as HTMLButtonElement).disabled).toBe(false))
  })

  it('sin red tampoco queda mudo', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch') }))
    render(<WeakPointsSection weakPoints={puntos} />)
    fireEvent.click(screen.getByText('Matemática'))
    fireEvent.click(await screen.findByRole('button', { name: /Entrenar \(3 preguntas\)/ }))
    expect((await screen.findByRole('alert')).textContent).toContain(E.noSePudoArmar)
  })
})

/** LS473 · Un «Ver» por materia: cada uno dice de cuál (el nombre empieza con lo visible, WCAG 2.5.3). */
describe('WeakPointsSection · nombre de cada «Ver»', () => {
  it('con dos materias hay dos botones «Ver» con nombre distinto', () => {
    render(
      <WeakPointsSection
        weakPoints={[
          { topic: 't1', topicName: 'Sumas', subject: 'Matemática', count: 2 },
          { topic: 't2', topicName: 'Fuerzas', subject: 'Física', count: 1 },
        ]}
      />,
    )
    expect(screen.getByRole('button', { name: ETIQUETAS_ACCESIBLES.verDe('Matemática') })).toBeTruthy()
    expect(screen.getByRole('button', { name: ETIQUETAS_ACCESIBLES.verDe('Física') })).toBeTruthy()
    expect(ETIQUETAS_ACCESIBLES.verDe('Física').startsWith('Ver')).toBe(true)
  })
})
