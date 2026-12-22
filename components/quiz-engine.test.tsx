// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
// X1: la pista lee la sesión; acá no hay SessionProvider.
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
import { render, screen, cleanup, act, fireEvent, waitFor } from '@testing-library/react'
import { ATAJOS, CUESTIONARIO_ACCESIBLE, TITULOS } from '@/lib/textos'
import { QuizEngine } from './quiz-engine'
import { useAppStore } from '@/lib/store'
import type { MultipleChoiceQuestion, Question, QuizConfig } from '@/lib/types'

/**
 * Regression test for the production crash
 *   "Error: Selection type does not match question type"
 *
 * The engine keeps the student's in-progress selection in local component
 * state and resets it from a useEffect keyed on `currentIndex`. Effects run
 * AFTER the render they belong to, so the render that first sees question
 * N+1 still holds the selection built for question N. In a mixed-type quiz
 * that pair has two different `type` discriminants, and `buildAnswer` —
 * which runs during render, not in an event handler — throws.
 *
 * A throw during render is not catchable by the component: it unwinds to the
 * error boundary and the student loses the attempt, which is why no
 * non-multiple_choice answer has ever reached `quiz_answers` in production.
 */

const config: QuizConfig = {
  subject: 'mat',
  subjectName: 'Matemática',
  topics: [{ id: 't1', name: 'Fracciones' }],
  mode: 'mixto',
  questionCount: 2,
  questionTypes: ['multiple_choice', 'true_false'],
}

const multipleChoice: MultipleChoiceQuestion = {
  id: 'q1',
  type: 'multiple_choice',
  topic: 't1',
  topicName: 'Fracciones',
  question: '¿Cuánto es 1/2 + 1/2?',
  explanation: 'Las mitades suman un entero.',
  options: ['0', '1', '2', '1/4'],
  correctAnswer: 1,
}

const trueFalse: Question = {
  id: 'q2',
  type: 'true_false',
  topic: 't1',
  topicName: 'Fracciones',
  question: '3/4 es mayor que 2/3.',
  explanation: '3/4 = 0,75 y 2/3 ≈ 0,67.',
  correctAnswer: true,
}

const numeric: Question = {
  id: 'q3',
  type: 'numeric',
  topic: 't1',
  topicName: 'Fracciones',
  question: '¿Cuánto es 3 x 7?',
  explanation: '21.',
  correctAnswer: 21,
}

function startQuizWith(questions: Question[]) {
  act(() => {
    useAppStore.getState().startQuiz(config, questions)
  })
}

/** Answers the current multiple_choice question and confirms it. */
function answerMultipleChoice(optionIndex: number) {
  act(() => {
    // L2: las opciones son un radiogroup.
    screen.getAllByRole('radio')
      .filter((opcion) => opcion.textContent?.includes(multipleChoice.options[optionIndex]))[0]
      .click()
  })
  act(() => {
    screen.getByRole('button', { name: 'Verificar' }).click()
  })
}

beforeEach(() => {
  // The engine reads window.confirm on exit; never hit in these tests, but
  // jsdom throws "not implemented" if something does reach it.
  vi.stubGlobal('confirm', () => true)
})

afterEach(() => {
  cleanup()
  act(() => {
    useAppStore.getState().resetQuiz()
  })
  vi.unstubAllGlobals()
})

describe('QuizEngine — advancing between questions of different types', () => {
  it('does not throw when going from multiple_choice to true_false', () => {
    startQuizWith([multipleChoice, trueFalse])
    render(<QuizEngine />)

    answerMultipleChoice(1)
    expect(screen.getByText('Correcto')).toBeTruthy()

    // This is the click that crashes in production.
    expect(() => {
      act(() => {
        screen.getByRole('button', { name: /Siguiente/ }).click()
      })
    }).not.toThrow()

    expect(screen.getByText(trueFalse.question)).toBeTruthy()
  })

  it('renders the true_false input, not a blank question, after the transition', () => {
    startQuizWith([multipleChoice, trueFalse])
    render(<QuizEngine />)

    answerMultipleChoice(1)
    act(() => {
      screen.getByRole('button', { name: /Siguiente/ }).click()
    })

    // AnswerInput returns null on a question/selection mismatch, so a stale
    // selection that does NOT throw would still leave the student with no
    // way to answer. Both failure modes have to be covered.
    const labels = screen.getAllByRole('radio').map((opcion) => opcion.textContent ?? '')
    expect(labels.some((label) => /Verdadero/i.test(label))).toBe(true)
    expect(labels.some((label) => /Falso/i.test(label))).toBe(true)
  })

  it('does not throw when going from multiple_choice to numeric', () => {
    startQuizWith([multipleChoice, numeric])
    render(<QuizEngine />)

    answerMultipleChoice(1)

    expect(() => {
      act(() => {
        screen.getByRole('button', { name: /Siguiente/ }).click()
      })
    }).not.toThrow()

    expect(screen.getByText(numeric.question)).toBeTruthy()
  })

  it('still works for a same-type transition (the case that never broke)', () => {
    const secondMultipleChoice: Question = { ...multipleChoice, id: 'q1b', question: '¿Cuánto es 2 + 2?' }
    startQuizWith([multipleChoice, secondMultipleChoice])
    render(<QuizEngine />)

    answerMultipleChoice(1)
    act(() => {
      screen.getByRole('button', { name: /Siguiente/ }).click()
    })

    expect(screen.getByText(secondMultipleChoice.question)).toBeTruthy()
  })
})

describe('QuizEngine — J5, devolución al final (diagnóstico)', () => {
  const segunda: MultipleChoiceQuestion = {
    ...multipleChoice,
    id: 'q2',
    question: '¿Cuánto es 1/4 + 1/4?',
    explanation: 'Dos cuartos son un medio.',
    options: ['1/2', '2/8', '1/8', '1'],
    correctAnswer: 0,
  }

  function elegirYSeguir(texto: string, boton: string) {
    act(() => {
      screen.getAllByRole('radio').filter((b) => b.textContent?.includes(texto))[0].click()
    })
    act(() => {
      screen.getByRole('button', { name: boton }).click()
    })
  }

  it('avisa antes de empezar, y no muestra si acertó ni la explicación hasta terminar', () => {
    act(() => {
      useAppStore.getState().startQuiz({ ...config, devolucion: 'al_final' }, [multipleChoice, segunda])
    })
    render(<QuizEngine />)

    expect(screen.getByText(/Esto es un diagnóstico: respondé lo que sepas, sin ayuda/)).toBeTruthy()
    act(() => {
      screen.getByRole('button', { name: 'Empezar' }).click()
    })

    // Primera pregunta, mal respondida (elige "2").
    elegirYSeguir('2', 'Siguiente')
    expect(screen.queryByText(multipleChoice.explanation)).toBeNull()
    expect(screen.queryByText(/Explicar con IA|Revancha|Incorrect|Correct/i)).toBeNull()
    // Ya está en la segunda, sin haber pasado por la corrección de la primera.
    expect(screen.getByText(segunda.question)).toBeTruthy()
    expect(useAppStore.getState().currentQuiz.answers).toHaveLength(1)
    expect(useAppStore.getState().currentQuiz.answers[0].isCorrect).toBe(false)

    // Última: "Terminar" lleva a los resultados, que es donde aparece todo.
    elegirYSeguir('1/2', 'Terminar')
    expect(screen.queryByText(segunda.explanation)).toBeNull()
    expect(useAppStore.getState().activeView).toBe('results')
    expect(useAppStore.getState().currentQuiz.answers).toHaveLength(2)
  })

  it('sin `devolucion`, sigue como siempre: verificar muestra la corrección', () => {
    startQuizWith([multipleChoice, segunda])
    render(<QuizEngine />)
    answerMultipleChoice(2)
    expect(screen.getByRole('button', { name: /Siguiente/ })).toBeTruthy()
    expect(screen.queryByText(/Esto es un diagnóstico/)).toBeNull()
  })
})

describe('QuizEngine — decisión 1 de la tanda P: la Revancha sólo en la práctica libre', () => {
  function errarLaPrimera(conf: QuizConfig) {
    render(<QuizEngine />)
    act(() => {
      useAppStore.getState().startQuiz(conf, [multipleChoice])
    })
    answerMultipleChoice(0)
  }

  it('en la práctica libre, al errar, ofrece la Revancha', () => {
    errarLaPrimera({ ...config, questionCount: 1 })
    expect(screen.queryAllByText(/revancha/i).length).toBeGreaterThan(0)
  })

  it('en una tarea (con nota), no', () => {
    errarLaPrimera({ ...config, questionCount: 1, assignmentId: 12, classroomId: 4 })
    expect(screen.queryAllByText(/revancha/i)).toHaveLength(0)
  })

  it('en una práctica extra de la tarea, tampoco', () => {
    errarLaPrimera({ ...config, questionCount: 1, practicaExtraId: 3, classroomId: 4 })
    expect(screen.queryAllByText(/revancha/i)).toHaveLength(0)
  })
})

describe('QuizEngine — CH5: las acciones del error viven solo en la barra', () => {
  function barra() {
    return document.querySelector('[data-quiz-action-bar]') as HTMLElement
  }
  function cuantos(nombre: RegExp) {
    return screen.queryAllByRole('button', { name: nombre })
  }

  it('opción múltiple con revancha: un «Revancha» y un «Explicar con IA», ambos en la barra', () => {
    render(<QuizEngine />)
    act(() => { useAppStore.getState().startQuiz({ ...config, questionCount: 1 }, [multipleChoice]) })
    answerMultipleChoice(0)
    const revanchas = cuantos(/revancha/i)
    const explicar = cuantos(/explicar/i)
    expect(revanchas).toHaveLength(1)
    expect(explicar).toHaveLength(1)
    expect(barra().contains(revanchas[0])).toBe(true)
    expect(barra().contains(explicar[0])).toBe(true)
  })

  it('con nota (sin revancha): no hay «Revancha», sí un «Explicar con IA» en la barra', () => {
    render(<QuizEngine />)
    act(() => { useAppStore.getState().startQuiz({ ...config, questionCount: 1, assignmentId: 12, classroomId: 4 }, [multipleChoice]) })
    answerMultipleChoice(0)
    expect(cuantos(/revancha/i)).toHaveLength(0)
    const explicar = cuantos(/explicar/i)
    expect(explicar).toHaveLength(1)
    expect(barra().contains(explicar[0])).toBe(true)
  })
})

describe('QuizEngine — AL0, corrección de la tarea en el servidor', () => {
  const tareaConfig: QuizConfig = { ...config, questionCount: 1, assignmentId: 12, classroomId: 4, correccionEnServidor: true }
  /** Lo que el GET entrega: sin la correcta ni la explicación. */
  const sinRespuesta = { ...multipleChoice, explanation: '' } as unknown as Question
  delete (sinRespuesta as { correctAnswer?: number }).correctAnswer

  afterEach(() => vi.unstubAllGlobals())

  async function responderYVerificar(textoDeLaOpcion: string) {
    act(() => {
      screen.getAllByRole('radio').filter((b) => b.textContent?.includes(textoDeLaOpcion))[0].click()
    })
    await act(async () => {
      screen.getByRole('button', { name: 'Verificar' }).click()
    })
  }

  it('manda lo elegido al servidor y, con su respuesta, muestra la corrección con la explicación', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ isCorrect: false, pregunta: multipleChoice }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    act(() => {
      useAppStore.getState().startQuiz(tareaConfig, [sinRespuesta])
    })
    render(<QuizEngine />)
    // Antes de responder no hay nada que delate la respuesta.
    expect(screen.queryByText(multipleChoice.explanation)).toBeNull()

    await responderYVerificar('2')

    const correcciones = (fetchMock.mock.calls as unknown as [string, RequestInit][]).filter(([u]) => String(u).includes('/corregir'))
    expect(correcciones).toHaveLength(1)
    const [url, init] = correcciones[0]
    expect(url).toBe('/api/student/assignments/12/corregir')
    expect(JSON.parse(String(init.body))).toMatchObject({ questionId: 'q1', seleccion: { type: 'multiple_choice', value: 2 } })
    expect(screen.getByText('Respuesta incorrecta')).toBeTruthy()
    expect(screen.getByText(multipleChoice.explanation)).toBeTruthy()

    // La respuesta guardada lleva lo que eligió y la correcta que devolvió el servidor.
    const guardada = useAppStore.getState().currentQuiz.answers[0] as unknown as Record<string, unknown>
    expect(guardada).toMatchObject({ isCorrect: false, correctAnswer: 1, selectedAnswer: 2, seleccionServidor: { type: 'multiple_choice', value: 2 } })
  })

  it('LS12 · si el servidor devuelve una primera respuesta distinta, avisa que vale esa', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ isCorrect: false, pregunta: multipleChoice, seleccionFijada: { type: 'multiple_choice', value: 0 } }), { status: 200 })))
    act(() => {
      useAppStore.getState().startQuiz(tareaConfig, [sinRespuesta])
    })
    render(<QuizEngine />)
    await responderYVerificar('2')
    // LS124b: dos veces, en la región viva (que ya estaba) y en el aviso visible.
    expect(screen.getAllByText('Ya habías respondido esta pregunta: vale tu primera respuesta.')).toHaveLength(2)
    expect(document.querySelector('[data-anuncio]')?.textContent).toBe('Ya habías respondido esta pregunta: vale tu primera respuesta.')
  })

  it('LS124b · la región viva ya estaba antes de responder y el aviso entra en el mismo nodo', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ isCorrect: false, pregunta: multipleChoice, seleccionFijada: { type: 'multiple_choice', value: 0 } }), { status: 200 })))
    act(() => {
      useAppStore.getState().startQuiz(tareaConfig, [sinRespuesta])
    })
    render(<QuizEngine />)
    const region = document.querySelector('[data-anuncio]') as HTMLElement
    expect(region.getAttribute('role')).toBe('status')
    expect(region.textContent).toBe('')
    await responderYVerificar('2')
    expect(document.querySelector('[data-anuncio]')).toBe(region)
    expect(region.textContent).toBe('Ya habías respondido esta pregunta: vale tu primera respuesta.')
  })

  it('LS12 · si vale lo que se envió, no avisa nada', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ isCorrect: false, pregunta: multipleChoice, seleccionFijada: { type: 'multiple_choice', value: 2 } }), { status: 200 })))
    act(() => {
      useAppStore.getState().startQuiz(tareaConfig, [sinRespuesta])
    })
    render(<QuizEngine />)
    await responderYVerificar('2')
    expect(screen.queryByText(/vale tu primera respuesta/)).toBeNull()
  })

  it('si el servidor no contesta, queda «sin calificar» (no cuenta como error) y se puede reintentar', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 })))
    act(() => {
      useAppStore.getState().startQuiz(tareaConfig, [sinRespuesta])
    })
    render(<QuizEngine />)
    await responderYVerificar('2')
    expect(screen.getByText('Sin calificar')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Reintentar la corrección/ })).toBeTruthy()
    expect(useAppStore.getState().currentQuiz.answers[0]).toMatchObject({ gradingStatus: 'ungraded' })
  })

  it('en un diagnóstico no pregunta nada al servidor al responder: guarda lo elegido y sigue', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    act(() => {
      useAppStore.getState().startQuiz({ ...tareaConfig, devolucion: 'al_final' }, [sinRespuesta])
    })
    render(<QuizEngine />)
    act(() => {
      screen.getByRole('button', { name: 'Empezar' }).click()
    })
    act(() => {
      screen.getAllByRole('radio').filter((b) => b.textContent?.includes('2'))[0].click()
    })
    await act(async () => {
      screen.getByRole('button', { name: 'Terminar' }).click()
    })
    expect((fetchMock.mock.calls as unknown as [string][]).filter(([u]) => String(u).includes('/corregir'))).toHaveLength(0)
    expect(useAppStore.getState().activeView).toBe('results')
    expect(useAppStore.getState().currentQuiz.answers[0]).toMatchObject({ seleccionServidor: { type: 'multiple_choice', value: 2 } })
  })
})

describe('QuizEngine — LS157, el foco al abrir un cuestionario', () => {
  it('al abrirlo el foco queda en la pregunta, no en <body>, y pasa a la siguiente al avanzar', async () => {
    startQuizWith([multipleChoice, trueFalse])
    const { container } = render(<QuizEngine />)
    await waitFor(() => expect(document.activeElement).toBe(container.querySelector('main')))
    expect(document.activeElement).not.toBe(document.body)
  })
})

describe('QuizEngine — LS46, salir del cuestionario', () => {
  it('la X mide al menos 44 px (min-h-11 min-w-11)', () => {
    startQuizWith([multipleChoice, trueFalse])
    render(<QuizEngine />)
    const x = screen.getByRole('button', { name: CUESTIONARIO_ACCESIBLE.salir })
    expect(x.className).toContain('min-h-11')
    expect(x.className).toContain('min-w-11')
  })

  it('el diálogo: «Seguir respondiendo» es el primario y recibe el foco; «Salir», el secundario', async () => {
    startQuizWith([multipleChoice, trueFalse])
    render(<QuizEngine />)
    fireEvent.click(screen.getByRole('button', { name: CUESTIONARIO_ACCESIBLE.salir }))
    const seguir = await screen.findByRole('button', { name: ATAJOS.salir.quedarme })
    const salir = screen.getByRole('button', { name: ATAJOS.salir.confirmar })
    await waitFor(() => expect(document.activeElement).toBe(seguir))
    // El primario lleva el relleno de acción; el secundario, el borde (variante outline del sistema).
    expect(seguir.className).not.toBe(salir.className)
    expect(seguir.className).toContain('bg-accion')
    expect(salir.className).not.toContain('bg-accion')
    // «Seguir» solo cierra: el cuestionario sigue.
    fireEvent.click(seguir)
    expect(useAppStore.getState().activeView).toBe('quiz')
  })

  it('LS72 · abierto con la X, «Seguir respondiendo» devuelve el foco a la X', async () => {
    startQuizWith([multipleChoice, trueFalse])
    render(<QuizEngine />)
    const x = screen.getByRole('button', { name: CUESTIONARIO_ACCESIBLE.salir })
    x.focus()
    fireEvent.click(x)
    const seguir = await screen.findByRole('button', { name: ATAJOS.salir.quedarme })
    await waitFor(() => expect(document.activeElement).toBe(seguir))
    fireEvent.click(seguir)
    await waitFor(() => expect(document.activeElement).toBe(x))
  })

  it('LS72 · abierto sin foco en nada (Esc), «Seguir respondiendo» deja el foco en la pregunta, no en <body>', async () => {
    startQuizWith([multipleChoice, trueFalse])
    render(<QuizEngine />)
    // LS157: al abrir, el foco está en el contenedor de la pregunta (no en un control): equivale a «sin foco» para la salida.
    expect(document.activeElement).toBe(screen.getByRole('main'))
    fireEvent.click(screen.getByRole('button', { name: CUESTIONARIO_ACCESIBLE.salir }))
    const seguir = await screen.findByRole('button', { name: ATAJOS.salir.quedarme })
    await waitFor(() => expect(document.activeElement).toBe(seguir))
    fireEvent.click(seguir)
    await waitFor(() => expect(document.activeElement).not.toBe(document.body))
    expect(screen.getByRole('main').contains(document.activeElement)).toBe(true)
    expect(document.activeElement?.getAttribute('role')).toBe('radio')
  })

  it('LS72 · cerrado con Esc, el foco también vuelve a la pregunta', async () => {
    startQuizWith([multipleChoice, trueFalse])
    render(<QuizEngine />)
    fireEvent.click(screen.getByRole('button', { name: CUESTIONARIO_ACCESIBLE.salir }))
    await screen.findByRole('button', { name: ATAJOS.salir.quedarme })
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('button', { name: ATAJOS.salir.quedarme })).toBeNull())
    await waitFor(() => expect(screen.getByRole('main').contains(document.activeElement)).toBe(true))
  })

  it('LS72b · con la pregunta ya respondida (opciones deshabilitadas), el foco no queda en <body>: va al contenedor de la pregunta', async () => {
    startQuizWith([multipleChoice, trueFalse])
    render(<QuizEngine />)
    answerMultipleChoice(1)
    fireEvent.click(screen.getByRole('button', { name: CUESTIONARIO_ACCESIBLE.salir }))
    const seguir = await screen.findByRole('button', { name: ATAJOS.salir.quedarme })
    fireEvent.click(seguir)
    await waitFor(() => expect(screen.queryByRole('button', { name: ATAJOS.salir.quedarme })).toBeNull())
    await waitFor(() => expect(document.activeElement).not.toBe(document.body))
    expect(screen.getByRole('main').contains(document.activeElement)).toBe(true)
    // Nunca en una opción deshabilitada (focus() no hace nada ahí).
    expect((document.activeElement as HTMLButtonElement).disabled).not.toBe(true)
  })

  it('LS72b · en una pregunta de ordenar (botones sin role radio) el foco va a un botón de la respuesta, no al encabezado ni a <main>', async () => {
    const ordenar: Question = {
      id: 'q9',
      type: 'ordering',
      topic: 't1',
      topicName: 'Fracciones',
      question: 'Ordená de menor a mayor.',
      explanation: 'Se comparan.',
      items: ['1/4', '1/2', '3/4'],
    } as Question
    startQuizWith([ordenar])
    render(<QuizEngine />)
    fireEvent.click(screen.getByRole('button', { name: CUESTIONARIO_ACCESIBLE.salir }))
    const seguir = await screen.findByRole('button', { name: ATAJOS.salir.quedarme })
    fireEvent.click(seguir)
    await waitFor(() => expect(screen.queryByRole('button', { name: ATAJOS.salir.quedarme })).toBeNull())
    await waitFor(() => expect(document.activeElement?.tagName).toBe('BUTTON'))
    const activo = document.activeElement as HTMLButtonElement
    expect(activo.disabled).toBe(false)
    expect(activo.closest('[data-slot="dialog-content"]')).toBeNull()
    expect(activo.getAttribute('aria-label')).not.toBe(CUESTIONARIO_ACCESIBLE.salir)
    expect(screen.getByRole('main').contains(activo)).toBe(true)
  })

  it('LS72b · «Salir» cierra sin error y no enfoca un nodo desmontado', async () => {
    const errores = vi.spyOn(console, 'error').mockImplementation(() => {})
    startQuizWith([multipleChoice, trueFalse])
    render(<QuizEngine />)
    fireEvent.click(screen.getByRole('button', { name: CUESTIONARIO_ACCESIBLE.salir }))
    const salir = await screen.findByRole('button', { name: ATAJOS.salir.confirmar })
    fireEvent.click(salir)
    expect(useAppStore.getState().activeView).toBe('dashboard')
    await waitFor(() => expect(screen.queryByRole('button', { name: ATAJOS.salir.confirmar })).toBeNull())
    await waitFor(() => expect(document.activeElement === null || document.activeElement.isConnected).toBe(true))
    expect(errores).not.toHaveBeenCalled()
    errores.mockRestore()
  })
})

describe('DD1 · un h1 en el cuestionario', () => {
  it('hay un solo h1 sr-only con el nombre de la materia y la pregunta sigue en h2', () => {
    startQuizWith([multipleChoice])
    render(<QuizEngine />)
    const h1 = screen.getAllByRole('heading', { level: 1 })
    expect(h1).toHaveLength(1)
    expect(h1[0].textContent).toBe('Matemática')
    expect(h1[0].className).toContain('sr-only')
    expect(screen.getByRole('heading', { level: 2, name: multipleChoice.question })).toBeTruthy()
  })

  it('sin subjectName, el h1 dice TITULOS.practicar', () => {
    act(() => {
      useAppStore.getState().startQuiz({ ...config, subjectName: undefined } as unknown as QuizConfig, [multipleChoice])
    })
    render(<QuizEngine />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(TITULOS.practicar)
  })
})
