// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { PreguntasErradas } from './preguntas-erradas'
import { FiltroDeRevision } from './filtro-de-revision'

afterEach(cleanup)

describe('CE7a · PreguntasErradas', () => {
  it('lista cada pregunta con lo que marcó y la correcta, y la cuenta', () => {
    render(
      <PreguntasErradas
        preguntas={[
          { id: 1, consigna: '¿Capital de Francia?', marco: 'A) Roma', correcta: 'B) París', tema: 'Capitales' },
          { id: 2, consigna: '2 + 2', marco: '', correcta: '4', tema: null },
        ]}
      />,
    )
    expect(screen.getByRole('heading', { name: 'Lo que erró en esta tarea' })).toBeTruthy()
    expect(screen.getByText('2 preguntas erradas')).toBeTruthy()
    const una = document.querySelector('[data-pregunta-errada="1"]')!
    expect(una.querySelector('[data-marco]')?.textContent).toBe('A) Roma')
    expect(una.querySelector('[data-correcta]')?.textContent).toBe('B) París')
    expect(document.querySelector('[data-pregunta-errada="2"] [data-marco]')?.textContent).toBe('No respondió')
  })

  it('sin preguntas no dibuja nada', () => {
    const { container } = render(<PreguntasErradas preguntas={[]} />)
    expect(container.innerHTML).toBe('')
  })

  it('con una sola, singular', () => {
    render(<PreguntasErradas preguntas={[{ id: 1, consigna: 'q', marco: 'x', correcta: 'y', tema: null }]} />)
    expect(screen.getByText('1 pregunta errada')).toBeTruthy()
  })

  it('CH3 · sin dato dice que no quedó guardado, no «No respondió»', () => {
    render(<PreguntasErradas preguntas={[{ id: 3, consigna: 'q', marco: '', correcta: '', tema: null, sinDato: true }]} />)
    const m = document.querySelector('[data-pregunta-errada="3"] [data-marco]')!
    expect(m.textContent).toBe('No quedó guardado lo que marcó')
    expect(screen.queryByText('No respondió')).toBeNull()
    expect(document.querySelector('[data-pregunta-errada="3"] [data-correcta]')?.textContent).toBe('No disponible')
  })

  it('CH8b · sin dato: tono propio (borde punteado, texto suave, ícono oculto) y la línea que dice de quién es la falta', () => {
    render(<PreguntasErradas preguntas={[{ id: 3, consigna: 'q', marco: '', correcta: '', tema: null, sinDato: true }, { id: 4, consigna: 'r', marco: '', correcta: '', tema: null }]} />)
    const caja = document.querySelector('[data-pregunta-errada="3"] [data-sin-dato]')!
    expect(caja.className).toContain('border-dashed')
    expect(caja.querySelector('[data-marco]')?.className).toContain('text-texto-suave')
    expect(caja.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
    expect(screen.getByText('Este intento se guardó sin esa respuesta. No es algo que hizo el alumno.')).toBeTruthy()
    // Un «No respondió» común no lleva ese tono ni esa línea.
    expect(document.querySelector('[data-pregunta-errada="4"] [data-sin-dato]')).toBeNull()
    expect(document.querySelectorAll('[data-sin-dato-nota]').length).toBe(1)
  })

  it('CH8b · la sección tiene un id estable al que baja el enlace del filtro', () => {
    render(
      <>
        <FiltroDeRevision alumno="Carla" tarea="T" hayAlgo erradas={3} />
        <PreguntasErradas preguntas={[{ id: 1, consigna: 'q', marco: 'x', correcta: 'y', tema: null }]} />
      </>,
    )
    const enlace = screen.getByRole('link', { name: 'Ir a lo que erró (3)' })
    expect(enlace.getAttribute('href')).toBe('#lo-que-erro')
    expect(document.getElementById('lo-que-erro')?.hasAttribute('data-preguntas-erradas')).toBe(true)
    expect(document.getElementById('lo-que-erro')?.className).toContain('scroll-mt')
  })

  it('CH8b · sin erradas, el filtro no ofrece el enlace', () => {
    render(<FiltroDeRevision alumno="Carla" tarea="T" hayAlgo={false} erradas={0} />)
    expect(screen.queryByRole('link', { name: /Ir a lo que erró/ })).toBeNull()
  })
})
