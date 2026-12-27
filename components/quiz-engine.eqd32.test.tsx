// @vitest-environment jsdom
/** EQD3.2 (4) · «Verificar» apagado dice qué falta en todos los tipos, no solo en la respuesta escrita. */
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QuizEngine } from './quiz-engine'
import { useAppStore } from '@/lib/store'
import { MOTOR_DEL_CUESTIONARIO as ME, RESPUESTA_NUMERICA } from '@/lib/textos'
import type { Question, QuizConfig } from '@/lib/types'

const config: QuizConfig = { unitIds: [1], topicIds: [1], mode: 'practico', difficulty: 'medio', questionCount: 1, grado: '1° año', nivel: 'secundario', subjectName: 'Matemática' } as unknown as QuizConfig
const base = { id: 1, topicName: 'Suma', explanation: 'Porque sí.' }
const opciones = ['Uno', 'Dos']

beforeEach(() => {
  vi.stubGlobal('matchMedia', (consulta: string) => ({ matches: false, media: consulta, addEventListener: () => {}, removeEventListener: () => {} }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  act(() => useAppStore.getState().setActiveView('dashboard'))
})

describe('EQD3.2 · qué falta para «Verificar»', () => {
  const casos: [tipo: string, pregunta: object, texto: () => string, nombre: RegExp, rol: 'radio' | 'checkbox'][] = [
    ['opción múltiple', { ...base, type: 'multiple_choice', question: '¿Cuál?', options: opciones, correctAnswer: 0 }, () => ME.elegiUnaOpcion, /Uno/, 'radio'],
    ['verdadero o falso', { ...base, type: 'true_false', question: '¿Es así?', correctAnswer: true }, () => ME.elegiUnaOpcion, /Verdadero/, 'radio'],
    ['varias correctas', { ...base, type: 'multiple_response', question: '¿Cuáles?', options: opciones, correctAnswers: [0] }, () => ME.elegiAlMenosUna, /Uno/, 'checkbox'],
  ]
  it.each(casos)('%s: lo dice junto al botón y se va al elegir', (_tipo, pregunta, texto, nombre, rol) => {
    act(() => useAppStore.getState().startQuiz(config, [pregunta as unknown as Question]))
    render(<QuizEngine />)
    const aviso = screen.getByText(texto())
    const boton = screen.getByRole('button', { name: 'Verificar' }) as HTMLButtonElement
    expect(boton.disabled).toBe(true)
    expect(boton.getAttribute('aria-describedby')).toBe(aviso.id)
    fireEvent.click(screen.getByRole(rol, { name: nombre }))
    expect(screen.queryByText(texto())).toBeNull()
    expect(boton.getAttribute('aria-describedby')).toBeNull()
  })
})

describe('EQD3.2 (revisión) · las palabras de la barra', () => {
  it('habla de huecos, como la pantalla', () => {
    expect(ME.completaTodo).toContain('huecos')
    expect(ME.completaTodo).not.toContain('casillero')
  })

  it('numérica ilegible: la barra dice lo mismo que el campo', () => {
    act(() => useAppStore.getState().startQuiz(config, [{ ...base, type: 'numeric', question: '¿Cuánto?', correctAnswer: 2, tolerance: 0 } as unknown as Question]))
    const { container } = render(<QuizEngine />)
    const boton = screen.getByRole('button', { name: 'Verificar' })
    fireEvent.change(container.querySelector('input')!, { target: { value: 'abc' } })
    const barra = document.getElementById(boton.getAttribute('aria-describedby')!)!
    expect(barra.textContent).toBe(ME.noEntendimosEseNumero)
    expect(RESPUESTA_NUMERICA.noEntendimos.startsWith(ME.noEntendimosEseNumero)).toBe(true)
  })
})
