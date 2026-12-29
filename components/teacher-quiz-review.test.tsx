// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TeacherQuizReview } from './teacher-quiz-review'
import type { MultipleChoiceQuestion, TeacherQuiz } from '@/lib/types'
import { REVISA_Y_APROBA, CONFIRMAR } from '@/lib/textos'
import { hayControlDeReporte } from '@/lib/reserva-del-reporte'

/**
 * Regresión del 24/08/2026, reportada probando con un cuestionario real:
 * después de guardar, el toast decía "Cuestionario guardado" pero el cartel
 * ámbar "Cambios sin guardar" seguía ahí, el botón Guardar seguía habilitado, y
 * salir pedía confirmación sobre un cuestionario que ya estaba guardado.
 *
 * ─── La causa ───────────────────────────────────────────────────────────────
 *
 * Postgres guarda `jsonb` reordenando las claves. La respuesta del PATCH vuelve
 * con el mismo dato y OTRO orden, así que comparar con `JSON.stringify` daba
 * distinto para siempre. Medido contra producción con `SELECT '{...}'::jsonb`:
 *
 *   enviado  : id, topic, topicName, type, question, options, correctAnswer...
 *   devuelto : id, type, topic, origin, options, question, topicName...
 *
 * ─── Por qué importa que este test exista ───────────────────────────────────
 *
 * El aviso de "cambios sin guardar" es la única defensa contra perder veinte
 * ediciones. Un aviso que aparece cuando no corresponde deja de leerse, y
 * entonces tampoco protege el día que sí corresponde. Por eso el fixture del
 * mock devuelve las claves DESORDENADAS a propósito: un mock que devuelva el
 * mismo orden que mandó el cliente pasa con el bug puesto y no prueba nada.
 */

const pregunta = (over: Partial<MultipleChoiceQuestion> = {}): MultipleChoiceQuestion => ({
  id: 'q1',
  topic: 't1',
  topicName: 'Funciones polinómicas',
  type: 'multiple_choice',
  question: 'El grado de p(x) es:',
  options: ['4', '3'],
  correctAnswer: 0,
  explanation: 'El mayor exponente.',
  ...over,
})

const quiz: TeacherQuiz = {
  id: 42,
  userId: 'u1',
  teacherProgramId: 14,
  title: 'Unidad 5',
  subjectName: 'Matemática',
  mode: 'mixto',
  status: 'saved',
  selectedTopics: [{ id: 't1', name: 'Funciones polinómicas' }],
  questionCount: 1,
  questions: [pregunta()],
  createdAt: '2026-08-24T00:00:00.000Z',
  updatedAt: '2026-08-24T00:00:00.000Z',
}

/**
 * Devuelve la pregunta con las claves en el orden en que las escupe `jsonb`,
 * que es lo que de verdad llega del PATCH.
 */
function comoLoDevuelvePostgres(texto: string) {
  return {
    id: 'q1',
    type: 'multiple_choice',
    topic: 't1',
    origin: 'editada',
    options: ['4', '3'],
    question: texto,
    topicName: 'Funciones polinómicas',
    explanation: 'El mayor exponente.',
    correctAnswer: 0,
  }
}

describe('TeacherQuizReview · estado de cambios sin guardar', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('LS162 · como página, el título es el h1; dentro de otra pantalla o de un diálogo no agrega otro h1', () => {
    const { unmount } = render(<TeacherQuizReview tituloComoPagina quiz={quiz} onClose={() => {}} onSaved={() => {}} />)
    expect(screen.getByRole('heading', { level: 1, name: quiz.title })).toBeTruthy()
    unmount()
    render(<TeacherQuizReview quiz={quiz} onClose={() => {}} onSaved={() => {}} />)
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
    expect(screen.getByText(quiz.title)).toBeTruthy()
  })

  it('LS162 · los botones de la barra y de valorar llegan a 44 px', () => {
    render(<TeacherQuizReview quiz={quiz} onClose={() => {}} onSaved={() => {}} />)
    for (const nombre of ['Volver', /^Guardar/]) {
      expect(screen.getByRole('button', { name: nombre }).className).toContain('min-h-11')
    }
    for (const b of screen.getAllByRole('button', { name: /Está bien|Está mal/ })) {
      expect(b.className).toContain('min-h-11')
    }
  })

  it('AU6c · el título puede ir en dos líneas y las acciones de cada pregunta llevan rótulo visible en el celular', () => {
    render(<TeacherQuizReview quiz={quiz} onClose={() => {}} onSaved={() => {}} />)
    const titulo = screen.getByText(quiz.title)
    expect(titulo.className).toContain('line-clamp-2')
    expect(titulo.className).not.toContain('truncate')
    for (const rotulo of ['Editar', 'Rehacer', 'Quitar']) {
      expect(screen.getByText(rotulo).className).not.toContain('hidden')
      const boton = screen.getByText(rotulo).closest('button')!
      expect(boton.className).toContain('h-11')
      expect(boton.parentElement!.className).toContain('grid-cols-2')
    }
  })

  it('arranca limpio y se ensucia al editar', async () => {
    const user = userEvent.setup({ delay: null })
    render(<TeacherQuizReview quiz={quiz} onClose={() => {}} onSaved={() => {}} />)

    expect(screen.getByText('Todo guardado')).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Guardar/ }).hasAttribute('disabled')).toBe(true)

    await user.click(screen.getByRole('button', { name: 'Editar la pregunta 1' }))
    const enunciado = screen.getAllByRole('textbox')[0]
    await user.type(enunciado, '!')

    expect(screen.getByText('Cambios sin guardar')).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Guardar/ }).hasAttribute('disabled')).toBe(false)
  })

  it('queda limpio después de guardar, aunque el servidor devuelva las claves en otro orden', async () => {
    const user = userEvent.setup({ delay: null })

    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        quiz: {
          id: 42,
          question_count: 1,
          // Acá está el veneno: mismo dato, otro orden de claves.
          questions: [comoLoDevuelvePostgres('El grado de p(x) es:!')],
        },
      }),
    } as Response)

    render(<TeacherQuizReview quiz={quiz} onClose={() => {}} onSaved={() => {}} />)

    await user.click(screen.getByRole('button', { name: 'Editar la pregunta 1' }))
    await user.type(screen.getAllByRole('textbox')[0], '!')
    expect(screen.getByText('Cambios sin guardar')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: /^Guardar/ }))

    // Lo que fallaba: el cartel se quedaba en "Cambios sin guardar".
    await waitFor(() => {
      expect(screen.getByText('Todo guardado')).toBeTruthy()
    })
    expect(screen.queryByText('Cambios sin guardar')).toBeNull()
    expect(screen.getByRole('button', { name: /^Guardar/ }).hasAttribute('disabled')).toBe(true)
  })

  it('después de guardar, salir NO pide confirmación', async () => {
    const user = userEvent.setup({ delay: null })
    const onClose = vi.fn()

    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        quiz: { id: 42, question_count: 1, questions: [comoLoDevuelvePostgres('El grado de p(x) es:!')] },
      }),
    } as Response)

    render(<TeacherQuizReview quiz={quiz} onClose={onClose} onSaved={() => {}} />)

    await user.click(screen.getByRole('button', { name: 'Editar la pregunta 1' }))
    await user.type(screen.getAllByRole('textbox')[0], '!')
    await user.click(screen.getByRole('button', { name: /^Guardar/ }))
    await waitFor(() => expect(screen.getByText('Todo guardado')).toBeTruthy())

    await user.click(screen.getByRole('button', { name: 'Volver' }))

    // Sin cambios pendientes, "Volver" tiene que salir derecho.
    expect(screen.queryByText('Tenés cambios sin guardar')).toBeNull()
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('EQB3.5 · guardar una edición marca la pregunta como revisada', async () => {
    const user = userEvent.setup({ delay: null })
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ quiz: { id: 42, question_count: 1, questions: [comoLoDevuelvePostgres('El grado de p(x) es:!')] } }),
    } as Response)
    render(<TeacherQuizReview quiz={quiz} onClose={() => {}} onSaved={() => {}} />)
    expect(document.querySelector('[data-contador-revisadas]')?.textContent).toBe('0 de 1 revisada')

    await user.click(screen.getByRole('button', { name: 'Editar la pregunta 1' }))
    await user.type(screen.getAllByRole('textbox')[0], '!')
    await user.click(screen.getByRole('button', { name: /^Guardar/ }))
    await waitFor(() => expect(screen.getByText('Todo guardado')).toBeTruthy())

    expect(document.querySelector('[data-contador-revisadas]')?.textContent).toBe('1 de 1 revisada')
  })

  it('EQB3.5 · en una tarea ya mandada no se ofrece «mandar»: el botón dice «Guardar cambios»', () => {
    const mandada: TeacherQuiz = { ...quiz, mandadas: [{ classroomId: 1, grupo: '3.° A', hasta: null, alumnos: 20, desde: null }] }
    render(<TeacherQuizReview quiz={mandada} onClose={() => {}} onSaved={() => {}} onAprobarYMandar={() => {}} />)
    expect(screen.queryByRole('button', { name: /mandar/i })).toBeNull()
    expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeTruthy()
  })

  it('C496 · en una tarea ya mandada la pantalla se llama «Editar preguntas» y el botón «Guardar cambios»', () => {
    const mandada: TeacherQuiz = { ...quiz, mandadas: [{ classroomId: 1, grupo: '3.° A', hasta: null, alumnos: 20, desde: null }] }
    render(<TeacherQuizReview quiz={mandada} onClose={() => {}} onSaved={() => {}} />)
    expect(document.querySelector('[data-titulo-de-la-pantalla]')?.textContent).toBe('Editar preguntas')
    expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeTruthy()
    expect(screen.getByRole('button', { name: REVISA_Y_APROBA.aprobarEtiqueta(1) })).toBeTruthy()
  })

  it('C496 · sin mandar sigue «Revisá y aprobá»', () => {
    render(<TeacherQuizReview quiz={quiz} onClose={() => {}} onSaved={() => {}} />)
    expect(document.querySelector('[data-titulo-de-la-pantalla]')?.textContent).toBe(REVISA_Y_APROBA.titulo)
  })

  it('C496 · en una tarea ya mandada no hay contador de revisadas', () => {
    const mandada: TeacherQuiz = { ...quiz, mandadas: [{ classroomId: 1, grupo: '3.° A', hasta: null, alumnos: 20, desde: null }] }
    render(<TeacherQuizReview quiz={mandada} onClose={() => {}} onSaved={() => {}} />)
    expect(document.querySelector('[data-contador-revisadas]')).toBeNull()
    expect(document.querySelector('[data-barra-fija]')?.textContent).not.toMatch(/revisada/)
  })

  it('C496 · mandada y con ediciones: dice las editadas, sin separador suelto', () => {
    const mandada: TeacherQuiz = { ...quiz, questions: [pregunta({ origin: 'editada' })], mandadas: [{ classroomId: 1, grupo: '3.° A', hasta: null, alumnos: 20, desde: null }] }
    render(<TeacherQuizReview quiz={mandada} onClose={() => {}} onSaved={() => {}} />)
    expect(document.querySelector('[data-barra-fija] p')?.textContent).toBe(REVISA_Y_APROBA.editadas(1))
  })

  it('EQB3.5 · en una tarea sin mandar sigue «Aprobar y mandar»', () => {
    render(<TeacherQuizReview quiz={quiz} onClose={() => {}} onSaved={() => {}} onAprobarYMandar={() => {}} />)
    expect(screen.getByRole('button', { name: 'Aprobar y mandar' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Guardar$/ })).toBeTruthy()
  })

  it('EQB3.5b · una «editada» que no cambió entre guardados no se marca como revisada', async () => {
    const user = userEvent.setup({ delay: null })
    const q = pregunta({ origin: 'editada' })
    const conEditada: TeacherQuiz = { ...quiz, questions: [q] }
    vi.mocked(fetch).mockResolvedValue({ ok: true, status: 200, json: async () => ({ quiz: { id: 42, question_count: 2, questions: [q, pregunta({ id: 'q2', origin: 'editada' })] } }) } as Response)
    render(<TeacherQuizReview quiz={conEditada} onClose={() => {}} onSaved={() => {}} />)
    await user.click(screen.getByRole('button', { name: 'Editar la pregunta 1' }))
    await user.type(screen.getAllByRole('textbox')[0], '!')
    await user.click(screen.getByRole('button', { name: /^Guardar/ }))
    await waitFor(() => expect(screen.getByText('Todo guardado')).toBeTruthy())
    // Se editó q1 (marcada); la q2 que vino del servidor no se tocó.
    expect(document.querySelector('[data-contador-revisadas]')?.textContent).toBe('1 de 2 revisadas')
  })

  it('EQB3.5b · sin onAprobarYMandar, una tarea ya mandada también dice «Guardar cambios»', () => {
    const mandada: TeacherQuiz = { ...quiz, mandadas: [{ classroomId: 1, grupo: '3.° A', hasta: null, alumnos: 20, desde: null }] }
    render(<TeacherQuizReview quiz={mandada} onClose={() => {}} onSaved={() => {}} />)
    expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeTruthy()
  })

  it('con cambios pendientes, salir SÍ pide confirmación', async () => {
    const user = userEvent.setup({ delay: null })
    const onClose = vi.fn()

    render(<TeacherQuizReview quiz={quiz} onClose={onClose} onSaved={() => {}} />)

    await user.click(screen.getByRole('button', { name: 'Editar la pregunta 1' }))
    await user.type(screen.getAllByRole('textbox')[0], '!')
    await user.click(screen.getByRole('button', { name: 'Volver' }))

    expect(screen.getByText('Tenés cambios sin guardar')).toBeTruthy()
    expect(onClose).not.toHaveBeenCalled()
  })
})

/**
 * El flujo de regeneración, contra la forma REAL de las dos respuestas del
 * endpoint. La ruta devuelve `{ question }` con el id viejo conservado y
 * `origin: 'ai_regenerada'` (y NO guarda: el guardado pasa por el PATCH); el
 * fallo devuelve 502 con `{ question: null, error }`. Un mock que devolviera
 * "lo que el cliente espera" en vez de esto pasaría con el contrato roto — es
 * el mismo patrón del fixture desordenado de arriba.
 */
describe('TeacherQuizReview · regenerar una pregunta', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  const preguntaRegenerada = {
    // Como la arma la ruta: claves del schema de Zod, id viejo conservado,
    // origin de regeneración y la nota del docente adentro.
    id: 'q1',
    type: 'multiple_choice',
    topic: 't1',
    topicName: 'Funciones polinómicas',
    question: 'Si p(x) tiene grado 3, ¿cuál es el grado de su derivada?',
    options: ['2', '3'],
    correctAnswer: 0,
    explanation: 'Derivar baja el grado en uno.',
    origin: 'ai_regenerada',
    rejectionNote: 'Muy parecida a la anterior',
  }

  it('acepta la propuesta: manda el índice y la nota, muestra la comparación y ensucia el estado', async () => {
    const user = userEvent.setup({ delay: null })
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ question: preguntaRegenerada }),
    } as Response)

    render(<TeacherQuizReview quiz={quiz} onClose={() => {}} onSaved={() => {}} />)

    await user.click(screen.getByRole('button', { name: 'Rehacer la pregunta 1' }))
    await user.type(screen.getByRole('textbox'), 'Muy parecida a la anterior')
    await user.click(screen.getByRole('button', { name: 'Rehacer' }))

    // La comparación lado a lado, sin aplicar todavía.
    await waitFor(() => expect(screen.getByText('Pregunta nueva')).toBeTruthy())

    const [url, init] = vi.mocked(fetch).mock.calls.find(([u]) => !/\/(valoraciones|no-contar)$/.test(String(u)))!
    expect(String(url)).toBe('/api/teacher/quizzes/42/regenerate-question')
    const body = JSON.parse(String((init as RequestInit).body))
    expect(body).toEqual({ questionIndex: 0, rejectionNote: 'Muy parecida a la anterior' })

    await user.click(screen.getByRole('button', { name: 'Usar la nueva' }))

    // La pregunta quedó reemplazada en el estado local y el guardado sigue
    // pendiente: regenerar NO escribe, eso es del PATCH.
    expect(screen.getByText(/grado de su derivada/)).toBeTruthy()
    expect(screen.getByText('Cambios sin guardar')).toBeTruthy()
    expect(vi.mocked(fetch).mock.calls.filter(([u]) => !/\/(valoraciones|no-contar)$/.test(String(u)))).toHaveLength(1)
  })

  it('el 502 real ({question: null, error}) no abre la comparación ni toca la pregunta', async () => {
    const user = userEvent.setup({ delay: null })
    vi.mocked(fetch).mockResolvedValue({
      ok: false,
      status: 502,
      json: async () => ({
        question: null,
        error: 'No pudimos regenerar la pregunta. Volvé a intentarlo en unos instantes.',
      }),
    } as Response)

    render(<TeacherQuizReview quiz={quiz} onClose={() => {}} onSaved={() => {}} />)

    await user.click(screen.getByRole('button', { name: 'Rehacer la pregunta 1' }))
    await user.click(screen.getByRole('button', { name: 'Rehacer' }))

    await waitFor(() => expect(vi.mocked(fetch).mock.calls.filter(([u]) => !/\/(valoraciones|no-contar)$/.test(String(u)))).toHaveLength(1))
    expect(screen.queryByText('Pregunta nueva')).toBeNull()
    expect(screen.getByText('El grado de p(x) es:')).toBeTruthy()
    expect(screen.getByText('Todo guardado')).toBeTruthy()
  })
})

describe('TeacherQuizReview · consigna que no encaja con su tipo (M2)', () => {
  const clarita = {
    id: 'q3',
    topic: 't1',
    topicName: 'Inecuaciones',
    type: 'true_false' as const,
    question:
      'Si al resolver una inecuación lineal multiplicamos ambos miembros por un número negativo, ¿qué sucede con el sentido de la desigualdad?',
    correctAnswer: true,
    explanation: 'Se invierte.',
  }

  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      // Una Response nueva por llamada: el cuerpo se lee una sola vez, y al
      // abrir también se piden las valoraciones (O8).
      vi.fn().mockImplementation(async () =>
        new Response(
          JSON.stringify({
            question: {
              ...pregunta({ id: 'q3', question: '¿Qué sucede con el sentido de la desigualdad?', options: ['Se invierte', 'Se mantiene', 'Desaparece', 'Depende'] }),
              origin: 'ai_regenerada',
            },
          }),
          { status: 200 },
        ),
      ),
    )
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('muestra el aviso y "Pasar a opción múltiple" pide la misma consigna con opciones', async () => {
    render(<TeacherQuizReview quiz={{ ...quiz, questions: [clarita] }} onClose={() => {}} onSaved={() => {}} />)

    expect(screen.getByText('Conviene reescribir esta pregunta')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Pasar a opción múltiple' }))

    const [url, init] = vi.mocked(fetch).mock.calls.find(([u]) => !/\/(valoraciones|no-contar)$/.test(String(u)))!
    expect(url).toBe('/api/teacher/quizzes/42/regenerate-question')
    expect(JSON.parse((init as RequestInit).body as string)).toMatchObject({ questionIndex: 0, convertirA: 'multiple_choice' })
    // La propuesta se compara antes de aplicarse, como cualquier regeneración.
    expect(await screen.findByText('Usar la nueva')).toBeTruthy()
  })

  it('"Editar" abre el editor de esa pregunta', async () => {
    render(<TeacherQuizReview quiz={{ ...quiz, questions: [clarita] }} onClose={() => {}} onSaved={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: 'Editar: pregunta 1' }))
    expect(screen.queryByText('Conviene reescribir esta pregunta')).toBeNull()
    const listo = screen.getByRole('button', { name: 'Listo: terminar de editar la pregunta 1' })
    expect(listo).toBeTruthy()
    // EQB21.2 · H4: al pasar el mouse, el token de hover (el primario al 90 % daba 4,39:1 en claro).
    expect(listo.className).toContain('hover:bg-accion-hover')
    expect(listo.className).not.toContain('hover:bg-primary/90')
  })

  it('una afirmación bien escrita no muestra nada', () => {
    render(
      <TeacherQuizReview
        quiz={{ ...quiz, questions: [{ ...clarita, question: 'El sentido de la desigualdad se invierte al multiplicar por un negativo.' }] }}
        onClose={() => {}}
        onSaved={() => {}}
      />,
    )
    expect(screen.queryByText('Conviene reescribir esta pregunta')).toBeNull()
  })
})

describe('TeacherQuizReview · AB7, «Revisá y aprobá»', () => {
  const dos: TeacherQuiz = { ...quiz, questions: [pregunta(), pregunta({ id: 'q2', question: '¿Cuántas raíces tiene?' })], questionCount: 2 }

  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('el paso se llama «Revisá y aprobá» y el contador sube al aprobar una', async () => {
    const user = userEvent.setup({ delay: null })
    render(<TeacherQuizReview quiz={dos} onClose={() => {}} onSaved={() => {}} />)
    expect(screen.getByText('Revisá y aprobá')).toBeTruthy()
    expect(document.querySelector('[data-contador-revisadas]')?.textContent).toBe('0 de 2 revisadas')
    await user.click(screen.getByRole('button', { name: 'Aprobar la pregunta 1' }))
    expect(document.querySelector('[data-contador-revisadas]')?.textContent).toBe('1 de 2 revisadas')
    expect(screen.getByRole('button', { name: 'Aprobada: pregunta 1' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('EQB9.7 · la barra pegada es opaca y con borde', () => {
    render(<TeacherQuizReview quiz={dos} onClose={() => {}} onSaved={() => {}} />)
    const barra = document.querySelector('[data-contador-revisadas]')?.closest('.sticky') as HTMLElement
    expect(barra.className).toContain('bg-superficie-base')
    expect(barra.className).not.toMatch(/bg-superficie-base\//)
    expect(barra.className).toContain('border-borde')
  })

  describe('EQB9.7b · foco al entrar (opt-in)', () => {
    const rotulo = () => document.querySelector('[data-titulo-de-la-pantalla]') as HTMLElement

    it('sin `enfocarTitulo` el foco no se mueve', () => {
      render(<TeacherQuizReview quiz={dos} onClose={() => {}} onSaved={() => {}} />)
      expect(document.activeElement).toBe(document.body)
    })

    it('embebido (Mis tareas): el foco va al título «Revisá y aprobá», un h2 sin aria-label', () => {
      render(<TeacherQuizReview enfocarTitulo quiz={dos} onClose={() => {}} onSaved={() => {}} />)
      expect(document.activeElement).toBe(rotulo())
      expect(screen.getByRole('heading', { level: 2, name: 'Revisá y aprobá' })).toBe(rotulo())
      expect(rotulo().getAttribute('aria-label')).toBeNull()
    })

    it('modo página: el foco va al h1 del título, con tabIndex -1', () => {
      render(<TeacherQuizReview enfocarTitulo tituloComoPagina quiz={dos} onClose={() => {}} onSaved={() => {}} />)
      const h1 = screen.getByRole('heading', { level: 1, name: dos.title })
      expect(document.activeElement).toBe(h1)
      expect(h1.getAttribute('tabindex')).toBe('-1')
      // Un encabezado antes del h1 rompería el orden: en modo página el rótulo queda como texto.
      expect(rotulo().tagName).toBe('P')
    })

    it('EQE5 · con `editarPregunta` esa pregunta ya está en edición y el foco va a su editor, no al título', () => {
      render(<TeacherQuizReview enfocarTitulo tituloComoPagina editarPregunta={1} quiz={dos} onClose={() => {}} onSaved={() => {}} />)
      const editor = document.querySelector('[data-editor-de="1"]')!
      expect(editor.contains(document.activeElement)).toBe(true)
      expect(document.querySelector('[data-editor-de="0"]')).toBeNull()
    })

    it('EQE5 · un número de pregunta que no existe abre la pantalla de siempre', () => {
      render(<TeacherQuizReview enfocarTitulo tituloComoPagina editarPregunta={99} quiz={dos} onClose={() => {}} onSaved={() => {}} />)
      expect(document.querySelector('[data-editor-de]')).toBeNull()
      expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: dos.title }))
    })

    it('si el foco ya está en un control de la pantalla, no se mueve', () => {
      // Se simula que la docente ya tiene el foco en un botón de la pantalla cuando corre el efecto de montaje.
      const real = Object.getOwnPropertyDescriptor(Document.prototype, 'activeElement')!
      Object.defineProperty(document, 'activeElement', { configurable: true, get: () => document.querySelector('button') ?? document.body })
      try {
        render(<TeacherQuizReview enfocarTitulo quiz={dos} onClose={() => {}} onSaved={() => {}} />)
        expect(rotulo().ownerDocument.activeElement).toBe(document.querySelector('button'))
      } finally {
        delete (document as unknown as Record<string, unknown>).activeElement
        Object.defineProperty(Document.prototype, 'activeElement', real)
      }
      expect(document.activeElement).not.toBe(rotulo())
    })

    it('si el foco quedó fuera de la pantalla (el botón que la abrió), sí cede al rótulo', () => {
      const abrio = document.createElement('button')
      document.body.appendChild(abrio)
      abrio.focus()
      render(<TeacherQuizReview enfocarTitulo quiz={dos} onClose={() => {}} onSaved={() => {}} />)
      expect(document.activeElement).toBe(rotulo())
      abrio.remove()
    })

    it('dentro de un Dialog el foco es del diálogo, aunque se pida', async () => {
      const { Dialog, DialogContent, DialogTitle } = await import('@/components/ui/dialog')
      render(
        <Dialog open>
          <DialogContent>
            <DialogTitle>Revisá</DialogTitle>
            <TeacherQuizReview enfocarTitulo quiz={dos} onClose={() => {}} onSaved={() => {}} />
          </DialogContent>
        </Dialog>,
      )
      expect(document.activeElement).not.toBe(rotulo())
    })
  })

  it('LS195 · el nombre accesible de cada botón de la pregunta empieza con su texto visible', async () => {
    const user = userEvent.setup({ delay: null })
    render(<TeacherQuizReview quiz={dos} onClose={() => {}} onSaved={() => {}} />)
    const primera = () => screen.getByRole('button', { name: 'Quitar la pregunta 1' }).parentElement as HTMLElement
    const revisar = () => {
      for (const boton of Array.from(primera().querySelectorAll('button'))) {
        const visible = (boton.textContent ?? '').trim()
        const nombre = boton.getAttribute('aria-label') ?? ''
        expect(nombre.startsWith(visible), `«${nombre}» no empieza con «${visible}»`).toBe(true)
      }
    }
    revisar()
    await user.click(screen.getByRole('button', { name: 'Aprobar la pregunta 1' }))
    revisar()
    await user.click(screen.getAllByRole('button', { name: 'Editar la pregunta 1' })[0])
    revisar()
  })

  it('EQB19.3 · en la barra fija quedan solo el contador y «Aprobar y mandar»; lo demás va en el flujo', () => {
    render(<TeacherQuizReview quiz={dos} onClose={() => {}} onSaved={() => {}} onAprobarYMandar={vi.fn()} />)
    const barra = document.querySelector('[data-barra-fija]') as HTMLElement
    expect(document.querySelectorAll('.sticky')).toHaveLength(1)
    expect(barra.querySelector('[data-contador-revisadas]')).toBeTruthy()
    expect(Array.from(barra.querySelectorAll('button:not([data-reportar-en-el-cuestionario])'), (b) => b.textContent)).toEqual(['Aprobar y mandar'])
    expect(barra.querySelector('[data-titulo-de-la-pantalla]')).toBeNull()
    expect(barra.contains(screen.getByRole('button', { name: 'Volver' }))).toBe(false)
    expect(barra.contains(screen.getByText('Todo guardado'))).toBe(false)
  })

  it('EQB19.3b · con cambios sin guardar, el aviso y «Guardar» vuelven a la barra fija, al lado de «Aprobar y mandar»', async () => {
    const user = userEvent.setup({ delay: null })
    render(<TeacherQuizReview quiz={dos} onClose={() => {}} onSaved={() => {}} onAprobarYMandar={vi.fn()} />)
    const barra = () => document.querySelector('[data-barra-fija]') as HTMLElement
    const botones = () => Array.from(barra().querySelectorAll('button:not([data-reportar-en-el-cuestionario])'), (b) => b.textContent)
    expect(botones()).toEqual(['Aprobar y mandar'])
    expect(barra().textContent).not.toContain('Cambios sin guardar')
    await user.click(screen.getByRole('button', { name: 'Editar la pregunta 1' }))
    await user.type(screen.getByDisplayValue('El grado de p(x) es:'), ' x')
    expect(botones()).toEqual(['Guardar', 'Aprobar y mandar'])
    expect(barra().textContent).toContain('Cambios sin guardar')
    // Uno solo de cada: no quedan repetidos en la cabecera.
    expect(screen.getAllByRole('button', { name: 'Guardar' })).toHaveLength(1)
    expect(screen.getAllByText('Cambios sin guardar')).toHaveLength(1)
    expect(screen.queryByText('Todo guardado')).toBeNull()
  })

  it('EQB20.3 · a 390 y con cambios, contador y aviso arriba; «Guardar» y «Aprobar y mandar» mitad y mitad, sin desbordar a 320', async () => {
    const user = userEvent.setup({ delay: null })
    render(<TeacherQuizReview quiz={dos} onClose={() => {}} onSaved={() => {}} onAprobarYMandar={vi.fn()} />)
    const acciones = () => document.querySelector('[data-barra-fija] [data-acciones-de-la-barra]') as HTMLElement
    expect(acciones().className).toBe('contents')
    const mandar = screen.getByRole('button', { name: 'Aprobar y mandar' })
    await user.click(screen.getByRole('button', { name: 'Editar la pregunta 1' }))
    await user.type(screen.getByDisplayValue('El grado de p(x) es:'), ' x')
    for (const clase of ['flex', 'w-full', 'flex-wrap', 'gap-2', 'max-sm:[&>*]:flex-1', 'sm:contents']) expect(acciones().classList.contains(clase)).toBe(true)
    expect(Array.from(acciones().children, (b) => b.textContent)).toEqual(['Guardar', 'Aprobar y mandar'])
    expect(acciones().textContent).not.toContain('Cambios sin guardar')
    expect(acciones().querySelector('[data-contador-revisadas]')).toBeNull()
    // El botón no se vuelve a montar al aparecer el segundo.
    expect(screen.getByRole('button', { name: 'Aprobar y mandar' })).toBe(mandar)
  })

  it('EQB19.3 · sin «Aprobar y mandar», al lado del contador queda «Guardar»', () => {
    render(<TeacherQuizReview quiz={dos} onClose={() => {}} onSaved={() => {}} />)
    const botones = document.querySelectorAll('[data-barra-fija] button:not([data-reportar-en-el-cuestionario])')
    expect(Array.from(botones, (b) => b.textContent)).toEqual(['Guardar'])
  })

  it('LS230 · la cabecera a 390: «Volver» solo (con salto) y el título en su línea; el contador va después, en la barra fija', () => {
    render(<TeacherQuizReview quiz={dos} onClose={() => {}} onSaved={() => {}} tituloComoPagina />)
    const volver = screen.getByRole('button', { name: 'Volver' })
    const salto = volver.nextElementSibling as HTMLElement
    expect(salto.hasAttribute('data-salto-de-cabecera')).toBe(true)
    expect(salto.getAttribute('aria-hidden')).toBe('true')
    expect(salto.className).toContain('basis-full')
    expect(salto.className).toContain('sm:hidden')
    const bloque = salto.nextElementSibling as HTMLElement
    expect(bloque.hasAttribute('data-titulo-de-cabecera')).toBe(true)
    // EQD6.1 · El contorno del foco puesto en el título (2 px separado 2 px) no pisa el rótulo de arriba.
    expect(bloque.className).toContain('contents')
    expect(bloque.className).toContain('sm:block')
    const titulo = screen.getByRole('heading', { level: 1 })
    expect(titulo.className).toContain('basis-full')
    expect(titulo.className).toContain('mt-1')
    // El orden del DOM: título, estado de guardado, contador.
    const progreso = document.querySelector('[data-contador-revisadas]')!.parentElement as HTMLElement
    expect(titulo.compareDocumentPosition(progreso) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(progreso.className).toContain('flex-1')
    expect(screen.getByText('Todo guardado').compareDocumentPosition(progreso) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('sin onAprobarYMandar no aparece el botón de mandar', () => {
    render(<TeacherQuizReview quiz={dos} onClose={() => {}} onSaved={() => {}} />)
    expect(screen.queryByRole('button', { name: /Aprobar y mandar/ })).toBeNull()
  })

  it('«Aprobar y mandar» sin cambios: aprueba todas y manda sin guardar', async () => {
    const user = userEvent.setup({ delay: null })
    const onAprobarYMandar = vi.fn()
    render(<TeacherQuizReview quiz={dos} onClose={() => {}} onSaved={() => {}} onAprobarYMandar={onAprobarYMandar} />)
    await user.click(screen.getByRole('button', { name: /Aprobar y mandar/ }))
    // AG: con 0 revisadas pide confirmación antes de aprobar.
    expect(onAprobarYMandar).not.toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).toContain('No revisaste ninguna. ¿Aprobar las 2 igual?')
    await user.click(screen.getByRole('button', { name: 'Aprobar las 2 y mandar' }))
    expect(document.querySelector('[data-contador-revisadas]')?.textContent).toBe('2 de 2 revisadas')
    // Al abrir se leen las valoraciones; lo que no tiene que haber es un PATCH.
    expect(vi.mocked(fetch).mock.calls.some(([, init]) => (init as RequestInit | undefined)?.method === 'PATCH')).toBe(false)
    expect(onAprobarYMandar).toHaveBeenCalledWith(expect.objectContaining({ id: 42, questions: dos.questions }))
  })

  it('«Aprobar y mandar» con cambios: primero guarda y manda lo guardado', async () => {
    const user = userEvent.setup({ delay: null })
    const onAprobarYMandar = vi.fn()
    // Una respuesta nueva por llamada (el cuerpo se lee una sola vez); el PATCH devuelve lo guardado.
    vi.mocked(fetch).mockImplementation(async (_url, init) =>
      (init as RequestInit | undefined)?.method === 'PATCH'
        ? new Response(JSON.stringify({ quiz: { id: 42, question_count: 1, questions: [comoLoDevuelvePostgres('Editada')] } }), { status: 200 })
        : new Response(JSON.stringify({}), { status: 200 }),
    )
    render(<TeacherQuizReview quiz={quiz} onClose={() => {}} onSaved={() => {}} onAprobarYMandar={onAprobarYMandar} />)
    await user.click(screen.getByRole('button', { name: 'Editar la pregunta 1' }))
    const enunciado = screen.getByDisplayValue('El grado de p(x) es:')
    await user.clear(enunciado)
    await user.type(enunciado, 'Editada')
    await user.click(screen.getByRole('button', { name: /Aprobar y mandar/ }))
    await user.click(screen.getByRole('button', { name: /^(Aprobar las \d+ y mandar|Aprobar y mandar igual)$/ }))
    await waitFor(() => expect(onAprobarYMandar).toHaveBeenCalled())
    expect(fetch).toHaveBeenCalledWith('/api/teacher/quizzes/42', expect.objectContaining({ method: 'PATCH' }))
    expect(onAprobarYMandar.mock.calls[0][0].questions[0].question).toBe('Editada')
  })

  it('AG: con alguna revisada, «Aprobar y mandar» no pide confirmación; con 0, «Volver a revisar» no manda', async () => {
    const user = userEvent.setup({ delay: null })
    const onAprobarYMandar = vi.fn()
    render(<TeacherQuizReview quiz={dos} onClose={() => {}} onSaved={() => {}} onAprobarYMandar={onAprobarYMandar} />)
    await user.click(screen.getByRole('button', { name: /Aprobar y mandar/ }))
    await user.click(screen.getByRole('button', { name: 'Volver a revisar' }))
    expect(onAprobarYMandar).not.toHaveBeenCalled()
    expect(document.querySelector('[data-confirmar-sin-revisar]')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Aprobar la pregunta 1' }))
    await user.click(screen.getByRole('button', { name: /Aprobar y mandar/ }))
    // EQB2.3 · Con 1 de 2 revisada, se avisa de la que falta (mismo diálogo) y recién ahí manda.
    expect(document.querySelector('[data-confirmar-sin-revisar]')?.textContent).toContain('Revisaste 1 de 2. ¿Aprobar igual la que falta?')
    expect(onAprobarYMandar).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Aprobar y mandar igual' }))
    await waitFor(() => expect(onAprobarYMandar).toHaveBeenCalled())
  })

  it('EQB2.3 · la barra fija queda debajo del menú del Caparazón (--alto-barra), no detrás', () => {
    render(<TeacherQuizReview quiz={dos} onClose={() => {}} onSaved={() => {}} onAprobarYMandar={vi.fn()} />)
    const barra = screen.getByRole('button', { name: /Aprobar y mandar/ }).closest('[data-barra-fija]') as HTMLElement
    expect(barra.className).toContain('sticky')
    expect(barra.className).toContain('top-[var(--alto-barra,0px)]')
  })

  it('si el servidor pide decidir (ya hay intentos), no manda', async () => {
    const user = userEvent.setup({ delay: null })
    const onAprobarYMandar = vi.fn()
    vi.mocked(fetch).mockImplementation(async (_url, init) =>
      (init as RequestInit | undefined)?.method === 'PATCH'
        ? new Response(JSON.stringify({ requiresDecision: true, impact: { assignments: [], totalAttempts: 3, totalStudents: 2, requiresDecision: true } }), { status: 409 })
        : new Response(JSON.stringify({}), { status: 200 }),
    )
    render(<TeacherQuizReview quiz={quiz} onClose={() => {}} onSaved={() => {}} onAprobarYMandar={onAprobarYMandar} />)
    await user.click(screen.getByRole('button', { name: 'Editar la pregunta 1' }))
    await user.type(screen.getByDisplayValue('El grado de p(x) es:'), ' x')
    await user.click(screen.getByRole('button', { name: /Aprobar y mandar/ }))
    await user.click(screen.getByRole('button', { name: /^(Aprobar las \d+ y mandar|Aprobar y mandar igual)$/ }))
    await waitFor(() => expect(vi.mocked(fetch).mock.calls.some(([, init]) => (init as RequestInit | undefined)?.method === 'PATCH')).toBe(true))
    expect(onAprobarYMandar).not.toHaveBeenCalled()
  })
})

describe('TeacherQuizReview · LS371b, «Aprobar y mandar» en curso', () => {
  afterEach(() => cleanup())
  const uno: TeacherQuiz = { ...quiz, questions: [pregunta()], questionCount: 1 }

  it('con `mandando` el botón queda apagado y ocupado; sin eso, habilitado', () => {
    const { rerender } = render(<TeacherQuizReview quiz={uno} onClose={() => {}} onSaved={() => {}} onAprobarYMandar={() => {}} />)
    const boton = () => screen.getByRole('button', { name: /Aprobar y mandar/ }) as HTMLButtonElement
    expect(boton().disabled).toBe(false)
    expect(boton().getAttribute('aria-busy')).toBe('false')
    rerender(<TeacherQuizReview quiz={uno} onClose={() => {}} onSaved={() => {}} onAprobarYMandar={() => {}} mandando />)
    expect(boton().disabled).toBe(true)
    expect(boton().getAttribute('aria-busy')).toBe('true')
  })
})

describe('TeacherQuizReview · AC2, la tarea que salió de «Compartir»', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('«Aprobar y mandar» la deja aprobada (status saved) aunque no haya cambios, y manda la aprobada', async () => {
    const user = userEvent.setup({ delay: null })
    const onAprobarYMandar = vi.fn()
    vi.mocked(fetch).mockImplementation(async (_url, init) =>
      (init as RequestInit | undefined)?.method === 'PATCH'
        ? new Response(JSON.stringify({ quiz: { id: 42, question_count: 1, status: 'saved', questions: [comoLoDevuelvePostgres('El grado de p(x) es:')] } }), { status: 200 })
        : new Response(JSON.stringify({}), { status: 200 }),
    )
    render(<TeacherQuizReview quiz={{ ...quiz, status: 'pending_share' }} onClose={() => {}} onSaved={() => {}} onAprobarYMandar={onAprobarYMandar} />)
    await user.click(screen.getByRole('button', { name: /Aprobar y mandar/ }))
    await user.click(screen.getByRole('button', { name: /^(Aprobar las \d+ y mandar|Aprobar y mandar igual)$/ }))
    await waitFor(() => expect(onAprobarYMandar).toHaveBeenCalled())
    const patch = vi.mocked(fetch).mock.calls.find(([, init]) => (init as RequestInit | undefined)?.method === 'PATCH')
    expect(JSON.parse(String((patch?.[1] as RequestInit).body))).toMatchObject({ status: 'saved' })
    expect(onAprobarYMandar.mock.calls[0][0].status).toBe('saved')
  })
})

describe('AG5: quitar una pregunta pregunta antes', () => {
  const dos: TeacherQuiz = { ...quiz, questionCount: 2, questions: [pregunta(), pregunta({ id: 'q2', question: 'La raíz de x - 2 es:' })] }

  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
  })

  it('«Quitar» abre la confirmación y no saca nada hasta confirmar', async () => {
    const user = userEvent.setup({ delay: null })
    render(<TeacherQuizReview quiz={dos} onClose={() => {}} onSaved={() => {}} />)
    await user.click(screen.getByRole('button', { name: 'Quitar la pregunta 1' }))
    expect(screen.getByText(CONFIRMAR.quitarPregunta.titulo(1))).toBeTruthy()
    expect(screen.getByText('El grado de p(x) es:')).toBeTruthy()
    expect(screen.getByText('Todo guardado')).toBeTruthy()
  })

  it('«No quitar» la deja; «Sí, quitarla» la saca y marca cambios sin guardar', async () => {
    const user = userEvent.setup({ delay: null })
    render(<TeacherQuizReview quiz={dos} onClose={() => {}} onSaved={() => {}} />)
    await user.click(screen.getByRole('button', { name: 'Quitar la pregunta 1' }))
    await user.click(screen.getByRole('button', { name: CONFIRMAR.quitarPregunta.no }))
    await waitFor(() => expect(screen.queryByText(CONFIRMAR.quitarPregunta.titulo(1))).toBeNull())
    expect(screen.getByText('El grado de p(x) es:')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Quitar la pregunta 1' }))
    await user.click(screen.getByRole('button', { name: CONFIRMAR.quitarPregunta.si }))
    await waitFor(() => expect(screen.queryByText('El grado de p(x) es:')).toBeNull())
    expect(screen.getByText('La raíz de x - 2 es:')).toBeTruthy()
    expect(screen.getByText('Cambios sin guardar')).toBeTruthy()
  })
})

describe('TeacherQuizReview · corregir tipos (diálogo bajo demanda)', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('el diálogo no está hasta tocar «Corregir», aparece al tocarlo y al cerrarlo el foco vuelve al botón', async () => {
    const user = userEvent.setup({ delay: null })
    const marcada = { id: 'q1', type: 'true_false', topic: 't1', topicName: 'Divisibilidad', question: 'Aplicando el criterio, ¿es el número 1.242 divisible por 9?', correctAnswer: true, explanation: '' }
    const conMarcada = { ...quiz, questions: [marcada] } as unknown as TeacherQuiz
    render(<TeacherQuizReview quiz={conMarcada} onClose={() => {}} onSaved={() => {}} />)
    expect(screen.queryByRole('dialog')).toBeNull()
    const boton = screen.getByRole('button', { name: /^Corregir \d+ pregunta/ })
    await user.click(boton)
    expect(await screen.findByRole('dialog')).toBeTruthy()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(boton))
  })

  const vf = (id: string, question: string) => ({ id, type: 'true_false', topic: 't1', topicName: 'Divisibilidad', question, correctAnswer: true, explanation: '' })

  it('el aviso nombra cuáles son («la 2 y la 3») y no habla de «tipo»', () => {
    const preguntas = [vf('q0', 'El 12 es múltiplo de 3.'), vf('q1', 'Aplicando el criterio, ¿es el número 1.242 divisible por 9?'), vf('q2', 'Aplicando el criterio, ¿es el número 2.511 divisible por 9?')]
    render(<TeacherQuizReview quiz={{ ...quiz, questions: preguntas } as unknown as TeacherQuiz} onClose={() => {}} onSaved={() => {}} />)
    const aviso = screen.getByText(/Hay 2 preguntas que conviene reescribir/)
    expect(aviso.textContent).toBe('Hay 2 preguntas que conviene reescribir: la 2 y la 3.')
    expect(aviso.textContent).not.toMatch(/tipo/i)
  })

  it('al aplicar, el diálogo dice que no guarda y el foco va a «Guardar», que queda activo', async () => {
    const user = userEvent.setup({ delay: null })
    const antes = vf('q1', 'Aplicando el criterio, ¿es el número 1.242 divisible por 9?')
    const despues = vf('q1', 'El número 1.242 es divisible por 9.')
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify({ propuestas: [{ indice: 0, problema: 'vf-pregunta-si-no', antes, despues, via: 'regla' }] }), { status: 200 }))))
    render(<TeacherQuizReview quiz={{ ...quiz, questions: [antes] } as unknown as TeacherQuiz} onClose={() => {}} onSaved={() => {}} />)
    await user.click(screen.getByRole('button', { name: /^Corregir \d+ pregunta/ }))
    expect(await screen.findByText(/los cambios quedan en pantalla; guardás vos después/)).toBeTruthy()
    await user.click(await screen.findByRole('button', { name: /^Aplicar 1 cambio/ }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const guardar = screen.getByRole('button', { name: /^Guardar/ }) as HTMLButtonElement
    await waitFor(() => expect(document.activeElement).toBe(guardar))
    expect(guardar.disabled).toBe(false)
  })

  it('EQB11b: si aplica sólo una parte (destilda una), el foco también termina en «Guardar» y no en «Corregir»', async () => {
    const user = userEvent.setup({ delay: null })
    const a1 = vf('q1', 'Aplicando el criterio, ¿es el número 1.242 divisible por 9?')
    const a2 = vf('q2', 'Aplicando el criterio, ¿es el número 2.511 divisible por 9?')
    const d1 = vf('q1', 'El número 1.242 es divisible por 9.')
    const d2 = vf('q2', 'El número 2.511 es divisible por 9.')
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify({ propuestas: [
      { indice: 0, problema: 'vf-pregunta-si-no', antes: a1, despues: d1, via: 'regla' },
      { indice: 1, problema: 'vf-pregunta-si-no', antes: a2, despues: d2, via: 'regla' },
    ] }), { status: 200 }))))
    render(<TeacherQuizReview quiz={{ ...quiz, questions: [a1, a2] } as unknown as TeacherQuiz} onClose={() => {}} onSaved={() => {}} />)
    await user.click(screen.getByRole('button', { name: /^Corregir \d+ pregunta/ }))
    await user.click(await screen.findByRole('checkbox', { name: /pregunta 2/ }))
    await user.click(await screen.findByRole('button', { name: /^Aplicar 1 cambio/ }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const guardar = screen.getByRole('button', { name: /^Guardar/ })
    await waitFor(() => expect(document.activeElement).toBe(guardar))
    // Sigue marcada la pregunta 2: el botón «Corregir» está en el DOM, y no se queda con el foco.
    expect(screen.getByRole('button', { name: /^Corregir 1 pregunta/ })).toBeTruthy()
    expect(document.activeElement).toBe(guardar)
  })
})

describe('TeacherQuizReview · EQB17.2b', () => {
  const dosVf = {
    id: 1,
    title: 'Unidad 5',
    status: 'saved',
    questions: [1, 2].map((n) => ({ id: `p${n}`, type: 'true_false', question: `Enunciado ${n}`, correctAnswer: true, explanation: 'x', topic: 't', topicName: 'Tema' })),
  } as unknown as TeacherQuiz
  const contador = () => document.querySelector('[data-contador-revisadas]')?.textContent

  it('dentro de un diálogo (`enDialogo`) el rótulo no es un encabezado: ya está el DialogTitle', () => {
    render(<TeacherQuizReview enDialogo quiz={dosVf} onClose={() => {}} onSaved={() => {}} />)
    // La barra se pega al borde del diálogo (descontando su `p-6`), no a la altura del encabezado de la app.
    expect(document.querySelector('[data-barra-fija]')!.className).toMatch(/(^| )-top-6( |$)/)
    expect(document.querySelector('[data-titulo-de-la-pantalla]')?.tagName).toBe('P')
    expect(screen.queryByRole('heading', { name: 'Revisá y aprobá' })).toBeNull()
  })

  it('pasar a «Editar» otra sin tocar «Listo» también da por revisada la que se editó', async () => {
    const user = userEvent.setup({ delay: null })
    render(<TeacherQuizReview quiz={dosVf} onClose={() => {}} onSaved={() => {}} />)
    await user.click(screen.getByRole('button', { name: 'Editar la pregunta 1' }))
    await user.type(screen.getByDisplayValue('Enunciado 1'), ' cambiado')
    await user.click(screen.getByRole('button', { name: 'Editar la pregunta 2' }))
    expect(contador()).toBe('1 de 2 revisadas')
    // La 2 no se tocó: salir de ella no la cuenta.
    await user.click(screen.getByRole('button', { name: 'Editar la pregunta 1' }))
    expect(contador()).toBe('1 de 2 revisadas')
  })
})

describe('EQC8.5 · el botón flotante de reportar no tapa «Aprobar y mandar»', () => {
  it('la revisión trae su control en la barra fija y el flotante se esconde mientras está', () => {
    const { unmount } = render(<TeacherQuizReview quiz={quiz} onClose={() => {}} onSaved={() => {}} onAprobarYMandar={vi.fn()} />)
    expect(document.querySelector('[data-barra-fija] [data-reportar-en-el-cuestionario]')).toBeTruthy()
    expect(hayControlDeReporte()).toBe(true)
    unmount()
    expect(hayControlDeReporte()).toBe(false)
  })

  it('en un diálogo no: ahí el flotante queda detrás y el panel no se podría usar', () => {
    render(<TeacherQuizReview quiz={quiz} onClose={() => {}} onSaved={() => {}} enDialogo />)
    expect(document.querySelector('[data-reportar-en-el-cuestionario]')).toBeNull()
    expect(hayControlDeReporte()).toBe(false)
  })
})

describe('EQC13.1 · la barra con cambios sin guardar', () => {
  it('el contador tiene un ancho mínimo: no queda una palabra por renglón', async () => {
    const { readFileSync } = await import('node:fs')
    const fuente = readFileSync('components/teacher-quiz-review.tsx', 'utf8')
    expect(fuente).toContain('<p className="nota min-w-[10rem] flex-1 text-texto-suave">')
  })
})

describe('EQC15.3 · en un diálogo, la barra fija le deja lugar a la X', () => {
  it('con `enDialogo` reserva el borde derecho; en la página, no', () => {
    render(<TeacherQuizReview enDialogo quiz={quiz} onClose={() => {}} onSaved={() => {}} />)
    expect(document.querySelector('[data-barra-fija]')!.className).toContain('pr-10')
    cleanup()
    render(<TeacherQuizReview quiz={quiz} onClose={() => {}} onSaved={() => {}} />)
    expect(document.querySelector('[data-barra-fija]')!.className).not.toContain('pr-10')
  })
})
