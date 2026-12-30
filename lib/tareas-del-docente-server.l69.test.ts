import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * L69-5 · La lista del panel llega sin las preguntas (con «Mandada a…» y la cuenta de las de tipo que no encaja): con
 * cientos de tareas acumuladas, bajarlas todas en cada carga era lo que más tráfico de Neon gastaba.
 */
const { sqlMock } = vi.hoisted(() => ({ sqlMock: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/mandadas-server', () => ({ leerMandadas: vi.fn(async () => new Map([[1, [{ classroomId: 4 }]]])) }))
vi.mock('@/lib/entregas-por-curso-server', () => ({ conEntregasPorCurso: vi.fn(async (_u: string, m: unknown) => m) }))

import { leerTareasDelDocente, TAREAS_CON_MARCADAS } from './tareas-del-docente-server'

const marcada = { id: 'a', type: 'true_false', question: '¿Es 1.242 divisible por 9?', correctAnswer: true }
const fila = (id: number, questions: unknown) => ({ id, user_id: 'doc', teacher_program_id: 3, title: `T${id}`, subject_name: 'M', mode: 'teorico', status: 'saved', selected_topics: [], question_count: 1, questions })

beforeEach(() => {
  vi.clearAllMocks()
  sqlMock.mockResolvedValue([fila(1, [marcada]), fila(2, null)])
})

describe('leerTareasDelDocente · L69-5 lista liviana', () => {
  it('sin preguntas, con la cuenta de marcadas y «Mandada a…»', async () => {
    const lista = (await leerTareasDelDocente('doc', { resumen: true, conMandadas: true })) as Record<string, unknown>[]
    expect(lista.every((q) => !('questions' in q))).toBe(true)
    expect(lista[0]).toMatchObject({ id: 1, marcadas: 1, mandadas: [{ classroomId: 4 }] })
    expect(lista[1]).toMatchObject({ id: 2, mandadas: [] })
    expect(lista[1]).not.toHaveProperty('marcadas')
  })

  it('de la base salen solo las preguntas de las más nuevas, sin la explicación', async () => {
    await leerTareasDelDocente('doc', { resumen: true, conMandadas: true })
    const [partes, ...params] = sqlMock.mock.calls[0] as [TemplateStringsArray, ...unknown[]]
    expect(partes.join('?')).toMatch(/row_number\(\) OVER/)
    expect(partes.join('?')).toContain("- 'explanation'")
    expect(params).toContain(TAREAS_CON_MARCADAS)
  })

  it('el resumen de siempre no cambia: ni preguntas, ni marcadas, ni mandadas', async () => {
    const lista = (await leerTareasDelDocente('doc', { resumen: true })) as Record<string, unknown>[]
    for (const q of lista) for (const clave of ['questions', 'marcadas', 'mandadas']) expect(q).not.toHaveProperty(clave)
  })
})
