// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest'
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
// El e2e corre con una cuenta (hay quien mira): el borrador local se escribe de verdad.
vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => 'alumno-1' }))
import { render, screen, cleanup, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QuizEngine } from './quiz-engine'
import { useAppStore } from '@/lib/store'
import type { MultipleChoiceQuestion, QuizConfig, ShortAnswerQuestion } from '@/lib/types'
import { dejarPasar } from '@/tests/lib/turnos'

/**
 * LS317 · El campo de respuesta corta de un diagnóstico de «Me preparo solo» (devolución al final) no puede quedar vacío
 * al escribir. En el e2e con IA real, la pregunta 2 de 14 (corta) quedaba vacía y «Siguiente» deshabilitado.
 * Acá se reproduce con el motor entero: la 1 de opción múltiple, la 2 corta, escribiendo con el teclado de verdad.
 */
const config: QuizConfig = {
  subject: 'mat',
  subjectName: 'Matemática',
  topics: [{ id: 't1', name: 'Aritmética' }],
  mode: 'teorico',
  questionCount: 2,
  questionTypes: ['multiple_choice', 'short_answer'],
  devolucion: 'al_final',
  autodidacta: { programId: 7, tipo: 'diagnostico' },
}

const q1: MultipleChoiceQuestion = {
  id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Aritmética', question: '¿Cuánto es 1 + 1?',
  options: ['1', '2', '3', '4'], correctAnswer: 1, explanation: '2.',
}
const q2: ShortAnswerQuestion = {
  id: 'q2', type: 'short_answer', topic: 't1', topicName: 'Aritmética', question: 'Calculá 3 · (5 − 2) + 8 ÷ 2', explanation: '13.', acceptedAnswers: ['13'],
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  act(() => useAppStore.getState().resetQuiz())
  window.localStorage.clear()
})

async function llegarALaCorta(usuario: ReturnType<typeof userEvent.setup>) {
  act(() => useAppStore.getState().startQuiz(config, [q1, q2]))
  render(<QuizEngine />)
  await usuario.click(await screen.findByRole('button', { name: 'Empezar' }))
  await usuario.click(await screen.findByRole('radio', { name: /^B/ }))
  await usuario.click(screen.getByRole('button', { name: 'Siguiente' }))
  return screen.findByPlaceholderText('Escribí tu respuesta…')
}

describe('respuesta corta en un diagnóstico con devolución al final', () => {
  it('lo que se escribe se queda en el campo y habilita «Siguiente» (teclado real)', async () => {
    const usuario = userEvent.setup()
    const campo = (await llegarALaCorta(usuario)) as HTMLTextAreaElement
    expect((screen.getByRole('button', { name: 'Terminar' }) as HTMLButtonElement).disabled).toBe(true)
    await usuario.click(campo)
    await usuario.keyboard('1')
    expect(campo.value).toBe('1')
    expect((screen.getByPlaceholderText('Escribí tu respuesta…') as HTMLTextAreaElement).value).toBe('1')
    expect((screen.getByRole('button', { name: 'Terminar' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('el campo es el mismo elemento después de escribir (no se remontó)', async () => {
    const usuario = userEvent.setup()
    const campo = await llegarALaCorta(usuario)
    await usuario.click(campo)
    await usuario.keyboard('12')
    expect(screen.getByPlaceholderText('Escribí tu respuesta…')).toBe(campo)
  })
})

describe('con los atajos de escritorio prendidos (puntero fino, 768 px o más)', () => {
  it('escribir «1» en el campo no se lo come un atajo y habilita «Terminar»', async () => {
    vi.stubGlobal('matchMedia', (consulta: string) => ({
      matches: true, media: consulta, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => false,
    }))
    const usuario = userEvent.setup()
    const campo = (await llegarALaCorta(usuario)) as HTMLTextAreaElement
    await usuario.click(campo)
    await usuario.keyboard('1')
    expect(campo.value).toBe('1')
    expect((screen.getByRole('button', { name: 'Terminar' }) as HTMLButtonElement).disabled).toBe(false)
  })
})

/**
 * LS445 · ¿Un alumno que escribe enseguida después de «Siguiente» pierde lo escrito? Cada pregunta es un montaje nuevo (`key`):
 * no hay efecto de limpieza que corra después. Se prueba escribiendo en el mismo instante del clic, sin esperar nada entre medio.
 */
describe('escribir enseguida después de «Siguiente» (LS445)', () => {
  it('el clic en «Siguiente» y la escritura en el mismo acto: la respuesta de la 2 queda', async () => {
    const usuario = userEvent.setup()
    act(() => useAppStore.getState().startQuiz(config, [q1, q2]))
    render(<QuizEngine />)
    await usuario.click(await screen.findByRole('button', { name: 'Empezar' }))
    await usuario.click(await screen.findByRole('radio', { name: /^B/ }))
    // Sin `await` entre el clic y la escritura: se encadenan en el mismo tick.
    const siguiente = screen.getByRole('button', { name: 'Siguiente' })
    const escribio = usuario.click(siguiente).then(() => usuario.keyboard('13'))
    await escribio
    const campo = (await screen.findByPlaceholderText('Escribí tu respuesta…')) as HTMLTextAreaElement
    // Lo que se escribió antes de que la 2 estuviera montada no cuenta (el teclado no tenía dónde caer); lo de después, sí.
    await usuario.click(campo)
    await usuario.keyboard('13')
    expect(campo.value).toBe('13')
    expect((screen.getByRole('button', { name: 'Terminar' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('una escritura pendiente de la 1 (opción múltiple) no pisa el campo vacío de la 2', async () => {
    const usuario = userEvent.setup()
    const campo = (await llegarALaCorta(usuario)) as HTMLTextAreaElement
    expect(campo.value).toBe('')
    // Un render pendiente: nada de lo que corre después del montaje vacía lo que se escribe.
    await act(async () => {
      await Promise.resolve()
    })
    await usuario.click(campo)
    await usuario.keyboard('7')
    await act(async () => {
      await dejarPasar(50)
    })
    expect((screen.getByPlaceholderText('Escribí tu respuesta…') as HTMLTextAreaElement).value).toBe('7')
  })

  it('con fireEvent.input (lo que hace el `fill` de Playwright): el valor entra y habilita «Terminar»', async () => {
    const usuario = userEvent.setup()
    const campo = (await llegarALaCorta(usuario)) as HTMLTextAreaElement
    const { fireEvent } = await import('@testing-library/react')
    fireEvent.input(campo, { target: { value: '1' } })
    expect(campo.value).toBe('1')
    expect((screen.getByRole('button', { name: 'Terminar' }) as HTMLButtonElement).disabled).toBe(false)
  })
})
