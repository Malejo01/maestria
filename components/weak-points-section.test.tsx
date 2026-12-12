// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { WeakPointsSection } from './weak-points-section'
import { ERRORES_QUE_SE_REPITEN as E } from '@/lib/textos'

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
    fireEvent.click(screen.getByRole('button', { name: 'Ver Matemática' }))
    const boton = await screen.findByRole('button', { name: /Entrenar \(3 preguntas\)/ })
    fireEvent.click(boton)
    const aviso = await screen.findByRole('alert')
    expect(aviso.textContent).toContain(E.noSePudoArmar)
    await waitFor(() => expect((screen.getByRole('button', { name: /Entrenar \(3 preguntas\)/ }) as HTMLButtonElement).disabled).toBe(false))
  })

  it('sin red tampoco queda mudo', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch') }))
    render(<WeakPointsSection weakPoints={puntos} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ver Matemática' }))
    fireEvent.click(await screen.findByRole('button', { name: /Entrenar \(3 preguntas\)/ }))
    expect((await screen.findByRole('alert')).textContent).toContain(E.noSePudoArmar)
  })
})

describe('LS447 · la tarjeta de una materia se abre con el teclado', () => {
  it('«Ver Matemática» es un botón de verdad (Tab llega) y abre con Enter', async () => {
    render(<WeakPointsSection weakPoints={puntos} />)
    const ver = screen.getByRole('button', { name: 'Ver Matemática' })
    await userEvent.tab()
    expect(document.activeElement).toBe(ver)
    await userEvent.keyboard('{Enter}')
    expect(await screen.findByRole('button', { name: /Entrenar \(3 preguntas\)/ })).toBeTruthy()
  })

  it('y con Espacio', async () => {
    render(<WeakPointsSection weakPoints={puntos} />)
    await userEvent.tab()
    await userEvent.keyboard(' ')
    expect(await screen.findByRole('button', { name: /Entrenar \(3 preguntas\)/ })).toBeTruthy()
  })

  it('la tarjeta ya no tiene onClick propio: el botón cubre toda la tarjeta (área extendida)', () => {
    render(<WeakPointsSection weakPoints={puntos} />)
    const ver = screen.getByRole('button', { name: 'Ver Matemática' })
    expect(ver.className).toContain('after:absolute')
    expect(ver.className).toContain('after:inset-0')
    expect(ver.closest('.relative')).not.toBeNull()
  })
})
