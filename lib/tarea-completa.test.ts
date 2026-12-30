// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { conPreguntas, marcadasDe } from './tarea-completa'
import { tareaDesdeFila } from './tarea-docente'
import { useAppStore } from './store'

/** L69-5 · La lista viene sin preguntas: se piden las de UNA tarea recién cuando se la usa. */
const liviana = () => tareaDesdeFila({ id: 7, question_count: 1, marcadas: 2, mandadas: [{ classroomId: 4, grupo: '3 A', hasta: null, alumnos: 1, desde: null }] })
const pregunta = { id: 'q', type: 'multiple_choice', question: '2+2', options: ['3', '4'], correctAnswer: 1 }

afterEach(() => vi.unstubAllGlobals())

describe('tarea-completa (L69-5)', () => {
  it('una tarea que ya trae sus preguntas se usa en el acto, sin pedir nada', () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const hacer = vi.fn()
    conPreguntas({ ...liviana(), questions: [pregunta] as never }, hacer, vi.fn())
    expect(hacer).toHaveBeenCalledTimes(1)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('una liviana pide la suya, la guarda en la lista y conserva a quién se mandó', async () => {
    const fetchMock = vi.fn(async () => Response.json({ quiz: { id: 7, question_count: 1, questions: [pregunta] } }))
    vi.stubGlobal('fetch', fetchMock)
    useAppStore.getState().setTeacherQuizzes([liviana()])
    const hacer = vi.fn()
    conPreguntas(liviana(), hacer, vi.fn())
    await vi.waitFor(() => expect(hacer).toHaveBeenCalled())
    expect((fetchMock.mock.calls[0] as unknown[])[0]).toBe('/api/teacher/quizzes/7')
    expect(hacer.mock.calls[0][0]).toMatchObject({ questions: [pregunta], mandadas: [{ classroomId: 4 }] })
    expect(useAppStore.getState().teacherQuizzes[0].questions).toHaveLength(1)
  })

  it('si el pedido falla, avisa y no hace nada', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'No está' }, { status: 404 })))
    const hacer = vi.fn()
    const fallar = vi.fn()
    conPreguntas(liviana(), hacer, fallar)
    await vi.waitFor(() => expect(fallar).toHaveBeenCalledWith('No está'))
    expect(hacer).not.toHaveBeenCalled()
  })

  it('las marcadas salen de las preguntas si están, y si no de la cuenta del servidor', () => {
    expect(marcadasDe(liviana())).toBe(2)
    expect(marcadasDe({ ...liviana(), questions: [pregunta] as never })).toBe(0)
  })
})
