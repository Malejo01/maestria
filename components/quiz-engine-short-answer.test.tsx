// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
// X1: la pista lee la sesión; acá no hay SessionProvider.
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
import { render, screen, cleanup, act, waitFor, fireEvent } from '@testing-library/react'
import { QuizEngine } from './quiz-engine'
import { useAppStore } from '@/lib/store'
import type { QuizConfig, ShortAnswerQuestion } from '@/lib/types'

// M1: el borrador local pide quién mira; acá sólo importa la corrección.
vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => null }))

/**
 * El fail-open de la corrección de respuestas cortas.
 *
 * El bug original tenía dos partes, y la segunda es la que casi no se ve:
 *
 *   const data = await response.json()
 *   const isCorrect = Boolean(data.isCorrect)
 *
 * `fetch` sólo rechaza por fallo de red, así que un **500 no lanza**: entraba
 * por el camino feliz, `data.isCorrect` daba `undefined`, `Boolean(undefined)`
 * daba `false`, y la respuesta se guardaba como incorrecta sin que el alumno
 * viera un solo aviso. El `catch` que existía sólo cubría la caída de red — y
 * aun ahí pasaba `isCorrect: false`.
 *
 * En la prueba del 2026-08-10 el endpoint falló ~224 veces sobre 238 respuestas.
 */

const config: QuizConfig = {
  subject: 'mat',
  subjectName: 'Matemática',
  topics: [{ id: 't1', name: 'Cónicas' }],
  mode: 'teorico',
  questionCount: 1,
  questionTypes: ['short_answer'],
}

/** Pregunta real del examen: la respuesta esperada NO coincide literalmente. */
const preguntaConceptual: ShortAnswerQuestion = {
  id: 'q1',
  type: 'short_answer',
  topic: 't1',
  topicName: 'Cónicas',
  question: '¿Cómo se llaman los dos puntos fijos de una elipse?',
  explanation: 'Se llaman focos.',
  acceptedAnswers: ['focos', 'los focos'],
}

/** Caso `alexpng15`: escribió exactamente lo esperado y quedó incorrecta. */
const preguntaLiteral: ShortAnswerQuestion = {
  id: 'q2',
  type: 'short_answer',
  topic: 't1',
  topicName: 'Aritmética',
  question: 'Calculá 3 · (5 − 2) + 8 ÷ 2',
  explanation: 'Es 13.',
  acceptedAnswers: ['13'],
}

function startQuizWith(questions: ShortAnswerQuestion[]) {
  act(() => {
    useAppStore.getState().startQuiz(config, questions)
  })
}

function escribirYVerificar(texto: string) {
  const textarea = screen.getByPlaceholderText('Escribí tu respuesta…')
  fireEvent.change(textarea, { target: { value: texto } })
  act(() => {
    screen.getByRole('button', { name: 'Verificar' }).click()
  })
}

/** La respuesta guardada en el store, que es la que termina en quiz_answers. */
function respuestaGuardada() {
  return useAppStore.getState().currentQuiz.answers[0]
}

beforeEach(() => {
  vi.stubGlobal('confirm', () => true)
})

afterEach(async () => {
  cleanup()
  // Radix programa un timer al cerrar un diálogo: se le da un turno para que corra antes del teardown (LS8).
  if (!vi.isFakeTimers()) await new Promise<void>((resolver) => setTimeout(resolver, 0))
  act(() => {
    useAppStore.getState().resetQuiz()
  })
  vi.unstubAllGlobals()
})

describe('corrección determinista, antes de la IA', () => {
  it('no llama a la API cuando la respuesta coincide con la esperada', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)

    startQuizWith([preguntaLiteral])
    render(<QuizEngine />)
    escribirYVerificar('13')

    await waitFor(() => expect(respuestaGuardada()).toBeTruthy())

    // Lo importante no es sólo que acierte: es que no haya red de por medio.
    // Con Gemini caído, este caso se sigue corrigiendo bien — y no abre fila
    // en ai_usage_log ni consume rate limit.
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(respuestaGuardada()).toMatchObject({ isCorrect: true })
    expect(respuestaGuardada().gradingStatus).toBeUndefined()
  })

  it('tolera tildes y mayúsculas sin salir del browser', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)

    startQuizWith([preguntaConceptual])
    render(<QuizEngine />)
    escribirYVerificar('Focos')

    await waitFor(() => expect(respuestaGuardada()).toBeTruthy())
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(respuestaGuardada()).toMatchObject({ isCorrect: true })
  })
})

describe('fail-open: la IA no contesta', () => {
  it('un 500 NO se guarda como incorrecta', async () => {
    // El corazón del bug: 500 con cuerpo de error, que no lanza.
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => ({ error: 'No se pudo corregir la respuesta' }),
    }))

    startQuizWith([preguntaConceptual])
    render(<QuizEngine />)
    escribirYVerificar('los puntos de referencia')

    await waitFor(() => expect(respuestaGuardada()).toBeTruthy())

    expect(respuestaGuardada().gradingStatus).toBe('ungraded')
    // Antes de este arreglo, esto era `true`.
    expect(respuestaGuardada().isCorrect).toBe(false)
  })

  it('se lo dice al alumno en vez de fallar en silencio', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => ({ error: 'boom' }),
    }))

    startQuizWith([preguntaConceptual])
    render(<QuizEngine />)
    escribirYVerificar('algo')

    // Ni "Correcto" ni "Respuesta incorrecta": un tercer estado propio.
    await waitFor(() => expect(screen.getByText('Sin calificar')).toBeTruthy())
    expect(screen.queryByText('Respuesta incorrecta')).toBeNull()
    expect(screen.getByText(/No cuenta como error en tu nota/)).toBeTruthy()
    expect(screen.getByRole('button', { name: /Reintentar la corrección/ })).toBeTruthy()
  })

  it('un fallo de red también queda sin calificar', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))

    startQuizWith([preguntaConceptual])
    render(<QuizEngine />)
    escribirYVerificar('algo')

    await waitFor(() => expect(respuestaGuardada()).toBeTruthy())
    expect(respuestaGuardada().gradingStatus).toBe('ungraded')
  })

  it('un 200 con un cuerpo sin booleano tampoco es una corrección', async () => {
    // El schema del modelo puede volver incompleto sin que el HTTP falle.
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ feedback: 'mmm' }),
    }))

    startQuizWith([preguntaConceptual])
    render(<QuizEngine />)
    escribirYVerificar('algo')

    await waitFor(() => expect(respuestaGuardada()).toBeTruthy())
    expect(respuestaGuardada().gradingStatus).toBe('ungraded')
  })

  it('el reintento puede resolver lo que quedó sin calificar', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({ error: 'boom' }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ isCorrect: true, feedback: 'Bien.' }) })
    vi.stubGlobal('fetch', fetchMock)

    startQuizWith([preguntaConceptual])
    render(<QuizEngine />)
    escribirYVerificar('los puntos de referencia')

    await waitFor(() => expect(screen.getByText('Sin calificar')).toBeTruthy())

    act(() => {
      screen.getByRole('button', { name: /Reintentar la corrección/ }).click()
    })

    await waitFor(() => expect(respuestaGuardada().gradingStatus).toBeUndefined())
    expect(respuestaGuardada()).toMatchObject({ isCorrect: true })
  })
})

describe('la IA sí contesta', () => {
  it('respeta el veredicto negativo del modelo', async () => {
    // Un fallo real tiene que seguir siendo un fallo: el fail-open no puede
    // convertirse en "todo lo que no entiendo lo perdono".
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ isCorrect: false, feedback: 'Se llaman focos.' }),
    }))

    startQuizWith([preguntaConceptual])
    render(<QuizEngine />)
    escribirYVerificar('vértices')

    await waitFor(() => expect(respuestaGuardada()).toBeTruthy())
    expect(respuestaGuardada().isCorrect).toBe(false)
    expect(respuestaGuardada().gradingStatus).toBeUndefined()
    expect(screen.getByText('Respuesta incorrecta')).toBeTruthy()
  })
})

describe('BX4 · «Siguiente» deshabilitado en una respuesta escrita dice qué falta', () => {
  it('muestra «Escribí tu respuesta para seguir», asociado al botón, y desaparece al escribir', () => {
    startQuizWith([preguntaConceptual])
    render(<QuizEngine />)
    const aviso = screen.getByText('Escribí tu respuesta para seguir')
    const boton = screen.getByRole('button', { name: 'Verificar' }) as HTMLButtonElement
    expect(boton.disabled).toBe(true)
    expect(boton.getAttribute('aria-describedby')).toBe(aviso.id)
    fireEvent.change(screen.getByPlaceholderText('Escribí tu respuesta…'), { target: { value: 'focos' } })
    expect(screen.queryByText('Escribí tu respuesta para seguir')).toBeNull()
    expect(boton.getAttribute('aria-describedby')).toBeNull()
  })
})

describe('BX4 · los símbolos matemáticos solo en materias de matemática', () => {
  const sinCuentas: ShortAnswerQuestion = { ...preguntaConceptual, question: '¿Qué autor propuso la teoría del apego?', topicName: 'Apego', acceptedAnswers: ['Bowlby'] }
  it('en Psicología el botón «Insertar símbolos matemáticos» no se ofrece', () => {
    useAppStore.setState({ ...useAppStore.getState() })
    act(() => {
      useAppStore.getState().startQuiz({ ...config, subjectName: 'Psicología Evolutiva' }, [sinCuentas])
    })
    render(<QuizEngine />)
    expect(screen.queryByRole('button', { name: 'Insertar símbolos matemáticos' })).toBeNull()
  })
  it('en Matemática, con una pregunta sin cuentas, sigue detrás del botón', () => {
    act(() => {
      useAppStore.getState().startQuiz({ ...config, subjectName: 'Matemática' }, [sinCuentas])
    })
    render(<QuizEngine />)
    expect(screen.getByRole('button', { name: 'Insertar símbolos matemáticos' })).toBeTruthy()
  })
})

// CH4 (C44): la devolución de lo que se resuelve sin IA depende de la vía: «repite» y «varias» no se confunden.
describe('corrección local incorrecta: cada vía dice lo suyo (CH4)', () => {
  const rio: ShortAnswerQuestion = {
    id: 'q3', type: 'short_answer', topic: 't1', topicName: 'Geografía', question: '¿Qué río separa Argentina de Uruguay y desemboca en el mar?',
    explanation: 'El Río de la Plata.', acceptedAnswers: ['Río de la Plata'],
  }
  const palabra: ShortAnswerQuestion = {
    id: 'q4', type: 'short_answer', topic: 't1', topicName: 'Lengua', question: '¿Qué clase de palabra es «correr»?',
    explanation: 'Es un verbo.', acceptedAnswers: ['verbo'],
  }

  it('varias respuestas pegadas: incorrecta, sin red, con «Escribiste varias respuestas»', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    startQuizWith([rio])
    render(<QuizEngine />)
    escribirYVerificar('Paraná, Uruguay, Río de la Plata')
    await waitFor(() => expect(respuestaGuardada()).toBeTruthy())
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(respuestaGuardada()).toMatchObject({ isCorrect: false })
    expect(screen.getByText(/Escribiste varias respuestas: elegí una\./)).toBeTruthy()
    expect(screen.queryByText(/Repetiste la pregunta/)).toBeNull()
  })

  it('repetir la pregunta: incorrecta, sin red, con «Repetiste la pregunta»', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    startQuizWith([palabra])
    render(<QuizEngine />)
    escribirYVerificar('qué clase de palabra es correr')
    await waitFor(() => expect(respuestaGuardada()).toBeTruthy())
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(respuestaGuardada()).toMatchObject({ isCorrect: false })
    expect(screen.getByText(/Repetiste la pregunta: escribí la respuesta\./)).toBeTruthy()
    expect(screen.queryByText(/Escribiste varias respuestas/)).toBeNull()
  })
})
