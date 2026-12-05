// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { QuizModeDialog } from './quiz-mode-dialog'
import { CLAVE_ULTIMO_MODO } from '@/lib/modo-y-cantidad'

afterEach(cleanup)
beforeEach(() => window.localStorage.clear())

function Prueba({
  rol,
  alElegir,
  conCantidad = true,
}: {
  rol: 'docente' | 'alumno'
  alElegir: (modo: string, cantidad?: number) => void
  conCantidad?: boolean
}) {
  const [valor, setValor] = useState('10')
  const ajustar = (d: number) => setValor((v) => String(Math.min(50, Math.max(5, Number(v) + d))))
  return (
    <QuizModeDialog
      open
      onOpenChange={() => {}}
      rol={rol}
      onSelectMode={alElegir}
      showQuestionCountSelector={conCantidad}
      questionCountValue={valor}
      onQuestionCountValueChange={setValor}
      onDecreaseQuestionCount={() => ajustar(-1)}
      onIncreaseQuestionCount={() => ajustar(1)}
      isQuestionCountValid={Number.isInteger(Number(valor)) && Number(valor) >= 5 && Number(valor) <= 50}
    />
  )
}

const boton = () => screen.getByRole('button', { name: /^Generar/ })

describe('AM4 · el diálogo de modo y cantidad', () => {
  it('el docente abre sin ningún modo marcado y «Generar» está deshabilitado con su motivo', () => {
    render(<Prueba rol="docente" alElegir={() => {}} />)
    for (const r of screen.getAllByRole('radio')) expect(r.getAttribute('aria-checked')).toBe('false')
    expect((boton() as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('Elegí qué tipo de preguntas querés')).toBeTruthy()
  })

  it('tocar un modo no genera; recién «Generar» llama con el modo y la cantidad', () => {
    const alElegir = vi.fn()
    render(<Prueba rol="docente" alElegir={alElegir} />)
    fireEvent.click(screen.getAllByRole('radio')[0])
    expect(alElegir).not.toHaveBeenCalled()
    expect(boton().textContent).toBe('Generar 10 preguntas teóricas')
    fireEvent.click(boton())
    expect(alElegir).toHaveBeenCalledTimes(1)
    expect(alElegir).toHaveBeenCalledWith('teorico', 10)
  })

  it('− y + y los atajos cambian la cantidad dentro del rango', () => {
    const alElegir = vi.fn()
    render(<Prueba rol="docente" alElegir={alElegir} />)
    fireEvent.click(screen.getAllByRole('radio')[1])
    fireEvent.click(screen.getByRole('button', { name: 'Una pregunta más' }))
    expect(boton().textContent).toBe('Generar 11 preguntas prácticas')
    fireEvent.click(screen.getByRole('button', { name: 'Una pregunta menos' }))
    fireEvent.click(screen.getByRole('button', { name: 'Una pregunta menos' }))
    expect(boton().textContent).toBe('Generar 9 preguntas prácticas')
    fireEvent.click(screen.getByRole('button', { name: '5 preguntas' }))
    fireEvent.click(screen.getByRole('button', { name: 'Una pregunta menos' }))
    expect(boton().textContent).toBe('Generar 5 preguntas prácticas')
    fireEvent.click(screen.getByRole('button', { name: '15 preguntas' }))
    fireEvent.click(boton())
    expect(alElegir).toHaveBeenCalledWith('practico', 15)
  })

  it('las flechas del teclado mueven la elección, sin generar', () => {
    const alElegir = vi.fn()
    render(<Prueba rol="docente" alElegir={alElegir} />)
    const radios = screen.getAllByRole('radio')
    fireEvent.keyDown(radios[0], { key: 'ArrowDown' })
    expect(radios[0].getAttribute('aria-checked')).toBe('true')
    fireEvent.keyDown(radios[0], { key: 'ArrowDown' })
    expect(radios[1].getAttribute('aria-checked')).toBe('true')
    expect(alElegir).not.toHaveBeenCalled()
  })

  it('el alumno abre con el último modo que usó y lo recuerda al generar', () => {
    window.localStorage.setItem(CLAVE_ULTIMO_MODO, 'mixto')
    const alElegir = vi.fn()
    render(<Prueba rol="alumno" alElegir={alElegir} conCantidad={false} />)
    expect(screen.getAllByRole('radio')[2].getAttribute('aria-checked')).toBe('true')
    expect(boton().textContent).toBe('Generar preguntas mixtas')
    fireEvent.click(screen.getAllByRole('radio')[0])
    fireEvent.click(boton())
    expect(alElegir).toHaveBeenCalledWith('teorico')
    expect(window.localStorage.getItem(CLAVE_ULTIMO_MODO)).toBe('teorico')
  })

  it('el docente no hereda el modo guardado', () => {
    window.localStorage.setItem(CLAVE_ULTIMO_MODO, 'mixto')
    render(<Prueba rol="docente" alElegir={() => {}} />)
    for (const r of screen.getAllByRole('radio')) expect(r.getAttribute('aria-checked')).toBe('false')
  })
})
