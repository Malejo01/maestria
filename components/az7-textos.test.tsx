// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { QuestionTypeSelector } from '@/components/question-type-selector'
import { LoadingScreen } from '@/components/loading-screen'
import { PRIMERA_VEZ } from '@/lib/textos'

afterEach(cleanup)

describe('AZ7 · textos de quien practica', () => {
  it('con variante alumno, las descripciones le hablan a él; con docente, no cambian', () => {
    const { unmount } = render(<QuestionTypeSelector value={['multiple_choice']} onChange={() => {}} variante="alumno" />)
    expect(screen.getByText('Escribís la respuesta; la IA la corrige.')).toBeTruthy()
    expect(screen.getByText('Ingresás un número.')).toBeTruthy()
    expect(screen.queryByText(/El alumno/)).toBeNull()
    unmount()
    render(<QuestionTypeSelector value={['multiple_choice']} onChange={() => {}} />)
    expect(screen.getByText('El alumno escribe la respuesta; la IA la corrige.')).toBeTruthy()
  })

  it('la espera con 20 preguntas avisa que puede tardar medio minuto; el valor por defecto no cambia', () => {
    const scroll = vi.fn()
    vi.stubGlobal('scrollTo', scroll)
    const { unmount } = render(<LoadingScreen preguntas={20} />)
    expect(screen.getByText('Armando tus preguntas. Con muchas puede tardar medio minuto.')).toBeTruthy()
    expect(scroll).toHaveBeenCalledWith(0, 0)
    unmount()
    render(<LoadingScreen />)
    expect(screen.getByText('Esto puede tardar unos segundos...')).toBeTruthy()
    vi.unstubAllGlobals()
  })

  it('la pista de la primera vez habla de las tareas, no de «cada pregunta»', () => {
    expect(PRIMERA_VEZ.pasos[2].texto).toContain('En las tareas')
    expect(PRIMERA_VEZ.pasos[2].texto).not.toContain('cada pregunta')
  })
})
