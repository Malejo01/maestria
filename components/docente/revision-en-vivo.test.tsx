// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { PreguntaEnVivo } from '@/lib/generacion-en-vivo'
import type { Question, TeacherQuiz } from '@/lib/types'

const { hook } = vi.hoisted(() => ({ hook: { current: null as unknown as Record<string, unknown> } }))
vi.mock('@/hooks/use-generar-en-vivo', () => ({ useGenerarEnVivo: () => hook.current }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))

import { ESPERA_DEL_BORRADOR_MS, RevisionEnVivo, type RevisionEnVivoProps } from './revision-en-vivo'

const pregunta = (n: number): Question =>
  ({ id: `q${n}`, type: 'true_false', question: `Enunciado ${n}`, correctAnswer: true, explanation: 'x', topic: 't', topicName: 'Tema' }) as Question
const enVivo = (n: number): PreguntaEnVivo => ({ id: `v${n}`, indice: n - 1, pregunta: pregunta(n) })

function crearHook(parcial: Record<string, unknown> = {}) {
  return {
    estado: 'generando',
    total: 4,
    preguntas: [] as PreguntaEnVivo[],
    avisos: [] as string[],
    error: null,
    bloqueo: null,
    generar: vi.fn(async () => {}),
    completarFaltantes: vi.fn(async () => {}),
    reemplazar: vi.fn(),
    quitar: vi.fn(),
    agregar: vi.fn(),
    cancelar: vi.fn(),
    ...parcial,
  }
}

interface Llamada {
  url: string
  metodo: string
  cuerpo: Record<string, unknown>
}
let llamadas: Llamada[]
let borradorEnPost: 'true' | null

function simularRed() {
  llamadas = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const cuerpo = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {}
      llamadas.push({ url, metodo: init?.method ?? 'GET', cuerpo })
      const respuesta = (datos: unknown, status = 200) => ({ ok: status < 400, status, json: async () => datos })
      if (url === '/api/teacher/quizzes') return respuesta({ quiz: { id: 77, title: 'T', mode: 'teorico', status: 'saved', questions: cuerpo.questions, borrador: borradorEnPost } })
      if (url.endsWith('/regenerate-question')) return respuesta({ question: { ...pregunta(9), id: 'q1' } })
      if (url.startsWith('/api/teacher/quizzes/')) return respuesta({ quiz: { id: 77, title: 'T', mode: 'teorico', status: 'saved', questions: cuerpo.questions, borrador: null } })
      return respuesta({})
    }),
  )
}

const fuenteGenerar = {
  tipo: 'generar' as const,
  cuerpo: { questionCount: 4, mode: 'teorico' },
  delBanco: [] as Question[],
  materia: 'Física',
  mode: 'teorico' as const,
  topics: [{ id: 't', name: 'Tema' }],
}

function props(extra: Partial<RevisionEnVivoProps> = {}): RevisionEnVivoProps {
  return {
    fuente: fuenteGenerar,
    resolverMateria: async () => 3,
    cuerpoParaAgregar: { mode: 'teorico' },
    alCerrar: vi.fn(),
    alCrearBorrador: vi.fn(),
    alGuardar: vi.fn(),
    alBloquear: vi.fn(),
    alAsignar: vi.fn(),
    alCompartir: vi.fn(),
    alProbar: vi.fn(),
    ...extra,
  }
}

const esperar = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const posts = () => llamadas.filter((l) => l.url === '/api/teacher/quizzes' && l.metodo === 'POST')
const patches = () => llamadas.filter((l) => l.metodo === 'PATCH')

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  borradorEnPost = 'true'
  simularRed()
  hook.current = crearHook()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('RevisionEnVivo · AM5 parte 2', () => {
  it('abre la revisión y pide la generación con el cuerpo; las preguntas aparecen a medida que llegan', async () => {
    const { rerender } = render(<RevisionEnVivo {...props()} />)
    expect((hook.current.generar as ReturnType<typeof vi.fn>)).toHaveBeenCalledWith(fuenteGenerar.cuerpo)
    expect(screen.getByRole('heading', { name: 'Revisá tu cuestionario (4)' })).toBeTruthy()
    expect(screen.queryByText('Enunciado 1')).toBeNull()

    hook.current = crearHook({ preguntas: [enVivo(1), enVivo(2)] })
    rerender(<RevisionEnVivo {...props()} />)
    expect(screen.getByText('Enunciado 1')).toBeTruthy()
    expect(screen.getByText('Enunciado 2')).toBeTruthy()
    expect(screen.getByText('Armando la pregunta 3 de 4…')).toBeTruthy()
  })

  it('las del banco se suman a la generación', () => {
    render(<RevisionEnVivo {...props({ fuente: { ...fuenteGenerar, delBanco: [pregunta(8)] } })} />)
    expect(hook.current.agregar).toHaveBeenCalledWith(pregunta(8))
  })

  it('el borrador se crea con la primera pregunta (borrador: true) y no antes', async () => {
    const p = props()
    const { rerender } = render(<RevisionEnVivo {...p} />)
    await esperar(50)
    expect(posts()).toHaveLength(0)

    hook.current = crearHook({ preguntas: [enVivo(1)] })
    rerender(<RevisionEnVivo {...p} />)
    await esperar(50)
    await waitFor(() => expect(posts()).toHaveLength(1))
    expect(posts()[0].cuerpo).toMatchObject({ borrador: true, teacherProgramId: 3, questionCount: 1 })
    expect(p.alCrearBorrador).toHaveBeenCalled()
  })

  it('las que siguen llegando se juntan en un solo PATCH, no uno por pregunta', async () => {
    const p = props()
    const { rerender } = render(<RevisionEnVivo {...p} />)
    hook.current = crearHook({ preguntas: [enVivo(1)] })
    rerender(<RevisionEnVivo {...p} />)
    await esperar(50)
    await waitFor(() => expect(posts()).toHaveLength(1))

    for (const n of [2, 3, 4]) {
      hook.current = crearHook({ preguntas: [1, 2, 3, 4].slice(0, n).map(enVivo) })
      rerender(<RevisionEnVivo {...p} />)
      await esperar(100)
    }
    expect(patches()).toHaveLength(0)
    await esperar(ESPERA_DEL_BORRADOR_MS)
    await waitFor(() => expect(patches()).toHaveLength(1))
    expect((patches()[0].cuerpo.questions as unknown[]).length).toBe(4)
  })

  it('se puede editar una pregunta mientras llegan las demás', async () => {
    const p = props()
    const { rerender } = render(<RevisionEnVivo {...p} />)
    hook.current = crearHook({ preguntas: [enVivo(1), enVivo(2)] })
    rerender(<RevisionEnVivo {...p} />)

    fireEvent.click(screen.getByRole('button', { name: 'Editar la pregunta 1' }))
    fireEvent.change(screen.getByDisplayValue('Enunciado 1'), { target: { value: 'Editado' } })
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar cambios' }))
    const reemplazar = hook.current.reemplazar as ReturnType<typeof vi.fn>
    expect(reemplazar).toHaveBeenCalledTimes(1)
    expect(reemplazar.mock.calls[0][0]).toBe('v1')
    expect((reemplazar.mock.calls[0][1] as Question).question).toBe('Editado')

    // Siguen llegando: la pantalla las muestra.
    hook.current = crearHook({ preguntas: [enVivo(1), enVivo(2), enVivo(3)] })
    rerender(<RevisionEnVivo {...p} />)
    expect(screen.getByText('Enunciado 3')).toBeTruthy()
  })

  it('cortado: «Completar las que faltan» pide las que faltan', () => {
    hook.current = crearHook({ estado: 'cortado', preguntas: [enVivo(1), enVivo(2)] })
    render(<RevisionEnVivo {...props()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Completar las que faltan' }))
    expect(hook.current.completarFaltantes).toHaveBeenCalled()
  })

  it('«Listo: guardar» hace PATCH con borrador: false y recién ahí aparecen las acciones de después', async () => {
    const p = props()
    hook.current = crearHook({ estado: 'listo', total: 2, preguntas: [enVivo(1), enVivo(2)] })
    render(<RevisionEnVivo {...p} />)
    await esperar(50)
    await waitFor(() => expect(posts()).toHaveLength(1))
    expect(screen.queryByRole('button', { name: 'Asignar a un grupo' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Listo: guardar' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Asignar a un grupo' })).toBeTruthy())
    const cierre = patches().find((l) => l.cuerpo.borrador === false)!
    expect(cierre.url).toBe('/api/teacher/quizzes/77')
    expect(p.alGuardar).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Compartir' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Asignar a un grupo' }))
    expect(p.alAsignar).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Probarlo yo' }))
    expect(p.alProbar).toHaveBeenCalled()
  })

  it('402: muestra el muro del plan y cierra la pantalla', () => {
    const bloqueo = { error: 'Tu plan venció', plan: { motivo: 'vencido', siguiente: null } }
    hook.current = crearHook({ estado: 'error', bloqueo })
    const p = props()
    render(<RevisionEnVivo {...p} />)
    expect(p.alBloquear).toHaveBeenCalledWith(bloqueo)
    expect(p.alCerrar).toHaveBeenCalled()
  })

  it('sin la 058 no rompe: queda guardado como listo, la pantalla lo dice y «Listo: guardar» anda', async () => {
    borradorEnPost = null
    hook.current = crearHook({ estado: 'listo', total: 1, preguntas: [enVivo(1)] })
    render(<RevisionEnVivo {...props()} />)
    await esperar(50)
    await waitFor(() => expect(screen.getByText(/Se guardó como cuestionario listo/)).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Listo: guardar' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Asignar a un grupo' })).toBeTruthy())
  })

  it('retomar un borrador: se abre listo, sin generar, y Rehacer usa la ruta de regenerar con su posición', async () => {
    hook.current = crearHook({ estado: 'inactivo' })
    const quiz = { id: 77, title: 'Guardado', mode: 'teorico', teacherProgramId: 3, subjectName: 'Física', selectedTopics: [], questionCount: 2, questions: [pregunta(1), pregunta(2)], borrador: true } as unknown as TeacherQuiz
    render(<RevisionEnVivo {...props({ fuente: { tipo: 'borrador', quiz } })} />)
    expect(hook.current.generar).not.toHaveBeenCalled()
    expect(screen.getByText('Enunciado 2')).toBeTruthy()
    expect(screen.queryByText(/Armando la pregunta/)).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Rehacer la pregunta 2' }))
    await waitFor(() => expect(llamadas.some((l) => l.url === '/api/teacher/quizzes/77/regenerate-question')).toBe(true))
    expect(llamadas.find((l) => l.url.endsWith('/regenerate-question'))!.cuerpo).toEqual({ questionIndex: 1 })
  })

  it('+ Agregar otra pregunta pide una sola, sin repetir las que hay', async () => {
    hook.current = crearHook({ estado: 'listo', total: 1, preguntas: [enVivo(1)] })
    render(<RevisionEnVivo {...props()} />)
    fireEvent.click(screen.getByRole('button', { name: '+ Agregar otra pregunta' }))
    await waitFor(() => expect(llamadas.some((l) => l.url === '/api/generate-quiz')).toBe(true))
    const pedido = llamadas.find((l) => l.url === '/api/generate-quiz')!.cuerpo
    expect(pedido.questionCount).toBe(1)
    expect((pedido.previousQuestions as unknown[]).length).toBe(1)
  })
})
