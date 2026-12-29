// @vitest-environment jsdom
import { REVISAR_CUESTIONARIO as T } from '@/lib/textos'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { GeneracionEnVivo } from '@/hooks/use-generar-en-vivo'
import type { PreguntaEnVivo } from '@/lib/generacion-en-vivo'
import type { Question, TeacherQuiz } from '@/lib/types'

const { hook, toast } = vi.hoisted(() => ({ hook: { current: null as unknown as Record<string, unknown> }, toast: vi.fn() }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }))

import { ESPERA_DE_DESHACER_MS, ESPERA_DEL_BORRADOR_MS, RevisionEnVivo, type RevisionEnVivoProps } from './revision-en-vivo'
import { cuerpoParaAgregarAlBorrador } from '@/lib/revision-en-vivo'
import { registroDeCambios } from '@/lib/cambios-sin-guardar'
import { tareaDesdeFila } from '@/lib/tarea-docente'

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
    reintentar: vi.fn(async () => {}),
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
  keepalive?: boolean
}
let llamadas: Llamada[]
let borradorEnPost: 'true' | null
/** Un PATCH normal que nunca termina (la red lenta de quien cierra la pestaña). */
let colgarPatchSinKeepalive = false

function simularRed() {
  llamadas = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const cuerpo = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {}
      llamadas.push({ url, metodo: init?.method ?? 'GET', cuerpo, keepalive: init?.keepalive })
      if (colgarPatchSinKeepalive && init?.method === 'PATCH' && !init.keepalive) return new Promise(() => {})
      const respuesta = (datos: unknown, status = 200) => ({ ok: status < 400, status, json: async () => datos })
      if (url === '/api/teacher/quizzes') return respuesta({ quiz: { id: 77, title: 'T', mode: 'teorico', status: 'saved', questions: cuerpo.questions, borrador: borradorEnPost } })
      if (url === '/api/generate-quiz') return respuesta({ questions: [pregunta(7)] })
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
    vivo: hook.current as unknown as GeneracionEnVivo,
    fuente: fuenteGenerar,
    resolverMateria: async () => 3,
    cuerpoParaAgregar: { mode: 'teorico' },
    alCerrar: vi.fn(),
    alCrearBorrador: vi.fn(),
    alCambiar: vi.fn(),
    alGuardar: vi.fn(),
    alBloquear: vi.fn(),
    alMandar: vi.fn(),
    alProbar: vi.fn(),
    ...extra,
  }
}

const esperar = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const posts = () => llamadas.filter((l) => l.url === '/api/teacher/quizzes' && l.metodo === 'POST')
const patches = () => llamadas.filter((l) => l.metodo === 'PATCH')

/** Mismo objeto durante todo el test (es la prop `vivo`): se le cambian los campos y se vuelve a pintar. */
function definirHook(parcial: Record<string, unknown> = {}) {
  hook.current = Object.assign(hook.current ?? {}, crearHook(parcial))
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  borradorEnPost = 'true'
  colgarPatchSinKeepalive = false
  simularRed()
  definirHook()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('RevisionEnVivo · AM5 parte 2', () => {
  it('abre la revisión; las preguntas aparecen a medida que llegan', async () => {
    const { rerender } = render(<RevisionEnVivo {...props()} />)
    expect(screen.getByRole('heading', { name: 'Revisá y aprobá (4)' })).toBeTruthy()
    expect(screen.queryByText('Enunciado 1')).toBeNull()

    definirHook({ preguntas: [enVivo(1), enVivo(2)] })
    rerender(<RevisionEnVivo {...props()} />)
    expect(screen.getByText('Enunciado 1')).toBeTruthy()
    expect(screen.getByText('Enunciado 2')).toBeTruthy()
    expect(screen.getByText('Armando la pregunta 3 de 4…')).toBeTruthy()
    await esperar(50) // LS136b: lo que el componente hace al final (crear el borrador) termina dentro de act
  })

  it('no pide la generación él mismo: con StrictMode no hay doble pedido ni banco duplicado', () => {
    render(
      <StrictMode>
        <RevisionEnVivo {...props({ fuente: { ...fuenteGenerar, delBanco: [pregunta(8)] } })} />
      </StrictMode>,
    )
    expect(hook.current.generar).not.toHaveBeenCalled()
    expect(hook.current.agregar).not.toHaveBeenCalled()
  })

  it('al abrir, el foco va al título', () => {
    render(<RevisionEnVivo {...props()} />)
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Revisá y aprobá (4)' }))
  })

  it('el borrador se crea con la primera pregunta (borrador: true) y no antes', async () => {
    const p = props()
    const { rerender } = render(<RevisionEnVivo {...p} />)
    await esperar(50)
    expect(posts()).toHaveLength(0)

    definirHook({ preguntas: [enVivo(1)] })
    rerender(<RevisionEnVivo {...p} />)
    await esperar(50)
    await waitFor(() => expect(posts()).toHaveLength(1))
    expect(posts()[0].cuerpo).toMatchObject({ borrador: true, teacherProgramId: 3, questionCount: 1 })
    expect(p.alCrearBorrador).toHaveBeenCalled()
  })

  it('las que siguen llegando se juntan en un solo PATCH, no uno por pregunta', async () => {
    const p = props()
    const { rerender } = render(<RevisionEnVivo {...p} />)
    definirHook({ preguntas: [enVivo(1)] })
    rerender(<RevisionEnVivo {...p} />)
    await esperar(50)
    await waitFor(() => expect(posts()).toHaveLength(1))

    for (const n of [2, 3, 4]) {
      definirHook({ preguntas: [1, 2, 3, 4].slice(0, n).map(enVivo) })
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
    definirHook({ preguntas: [enVivo(1), enVivo(2)] })
    rerender(<RevisionEnVivo {...p} />)

    fireEvent.click(screen.getByRole('button', { name: 'Editar la pregunta 1' }))
    fireEvent.change(screen.getByDisplayValue('Enunciado 1'), { target: { value: 'Editado' } })
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar cambios' }))
    const reemplazar = hook.current.reemplazar as ReturnType<typeof vi.fn>
    expect(reemplazar).toHaveBeenCalledTimes(1)
    expect(reemplazar.mock.calls[0][0]).toBe('v1')
    expect((reemplazar.mock.calls[0][1] as Question).question).toBe('Editado')

    // Siguen llegando: la pantalla las muestra.
    definirHook({ preguntas: [enVivo(1), enVivo(2), enVivo(3)] })
    rerender(<RevisionEnVivo {...p} />)
    expect(screen.getByText('Enunciado 3')).toBeTruthy()
    await esperar(50) // LS136b: lo que el componente hace al final (crear el borrador) termina dentro de act
  })

  it('cortado: «Pedir las que faltan» pide las que faltan', async () => {
    definirHook({ estado: 'cortado', preguntas: [enVivo(1), enVivo(2)] })
    render(<RevisionEnVivo {...props()} />)
    fireEvent.click(screen.getByRole('button', { name: /^Pedir las/ }))
    expect(hook.current.completarFaltantes).toHaveBeenCalled()
    await esperar(50) // LS136b: lo que el componente hace al final (crear el borrador) termina dentro de act
  })

  it('AS1: sin ninguna pregunta y fallido, el principal es «Reintentar», no se crea borrador y el texto no dice borrador', async () => {
    definirHook({ estado: 'error', total: 4, preguntas: [], error: 'x' })
    render(<RevisionEnVivo {...props()} />)
    await esperar(50)
    expect(screen.getByRole('alert').textContent).toMatch(/Revisá tu conexión y tocá Reintentar/)
    expect(screen.queryByRole('button', { name: 'Listo: guardar' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(hook.current.reintentar).toHaveBeenCalled()
    expect(posts()).toHaveLength(0)
  })

  it('AS1: con algunas y error a mitad, se puede guardar y pedir las que faltan', async () => {
    definirHook({ estado: 'error', total: 4, preguntas: [enVivo(1), enVivo(2)], error: 'x' })
    render(<RevisionEnVivo {...props()} />)
    await esperar(50)
    expect(screen.getByRole('alert').textContent).toMatch(/faltan 2 preguntas/)
    expect((screen.getByRole('button', { name: 'Guardar las 2 que llegaron' }) as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Pedir las 2 que faltan' }))
    expect(hook.current.completarFaltantes).toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
  })

  it('AS8: con falla a mitad, «Guardar las 2 que llegaron» guarda un cuestionario de esas 2 (no de 5)', async () => {
    definirHook({ estado: 'error', total: 5, preguntas: [enVivo(1), enVivo(2)], error: 'x' })
    render(<RevisionEnVivo {...props()} />)
    await esperar(50)
    fireEvent.click(screen.getByRole('button', { name: 'Guardar las 2 que llegaron' }))
    await waitFor(() => expect(patches().some((p) => (p.cuerpo as { borrador?: boolean }).borrador === false)).toBe(true))
    const final = patches().find((p) => (p.cuerpo as { borrador?: boolean }).borrador === false)!
    expect((final.cuerpo as { questions: unknown[] }).questions).toHaveLength(2)
    expect(JSON.stringify(final.cuerpo)).not.toMatch(/"questionCount":5/)
  })

  it('«Listo: guardar» hace PATCH con borrador: false y recién ahí aparecen las acciones de después', async () => {
    const p = props()
    definirHook({ estado: 'listo', total: 2, preguntas: [enVivo(1), enVivo(2)] })
    render(<RevisionEnVivo {...p} />)
    await esperar(50)
    await waitFor(() => expect(posts()).toHaveLength(1))
    expect(screen.queryByRole('button', { name: 'Mandar la tarea' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Listo: guardar' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Mandar la tarea' })).toBeTruthy())
    const cierre = patches().find((l) => l.cuerpo.borrador === false)!
    expect(cierre.url).toBe('/api/teacher/quizzes/77')
    expect(p.alGuardar).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button', { name: 'Compartir' })).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Mandar la tarea' })))

    fireEvent.click(screen.getByRole('button', { name: 'Mandar la tarea' }))
    expect(p.alMandar).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Probarlo yo' }))
    expect(p.alProbar).toHaveBeenCalled()
  })

  it('402: muestra el muro del plan y cierra la pantalla', () => {
    const bloqueo = { error: 'Tu plan venció', plan: { motivo: 'vencido', siguiente: null } }
    definirHook({ estado: 'error', bloqueo })
    const p = props()
    render(<RevisionEnVivo {...p} />)
    expect(p.alBloquear).toHaveBeenCalledWith(bloqueo)
    expect(p.alCerrar).toHaveBeenCalled()
  })

  it('sin la 058 no rompe: queda guardado como listo, la pantalla lo dice y «Listo: guardar» anda', async () => {
    borradorEnPost = null
    definirHook({ estado: 'listo', total: 1, preguntas: [enVivo(1)] })
    render(<RevisionEnVivo {...props()} />)
    await esperar(50)
    await waitFor(() => expect(screen.getAllByText(/Se guardó como tarea lista/)).toHaveLength(2)) // LS118a: el aviso visible y su <Anuncio>
    fireEvent.click(screen.getByRole('button', { name: 'Listo: guardar' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Mandar la tarea' })).toBeTruthy())
  })

  it('retomar un borrador: se abre listo, sin generar, y Rehacer usa la ruta de regenerar con su posición', async () => {
    definirHook({ estado: 'inactivo' })
    const quiz = { id: 77, title: 'Guardado', mode: 'teorico', teacherProgramId: 3, subjectName: 'Física', selectedTopics: [], questionCount: 2, questions: [pregunta(1), pregunta(2)], borrador: true } as unknown as TeacherQuiz
    render(<RevisionEnVivo {...props({ fuente: { tipo: 'borrador', quiz } })} />)
    expect(hook.current.generar).not.toHaveBeenCalled()
    expect(screen.getByText('Enunciado 2')).toBeTruthy()
    expect(screen.queryByText(/Armando la pregunta/)).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Rehacer la pregunta 2' }))
    await waitFor(() => expect(llamadas.some((l) => l.url === '/api/teacher/quizzes/77/regenerate-question')).toBe(true))
    expect(llamadas.find((l) => l.url.endsWith('/regenerate-question'))!.cuerpo).toEqual({ questionIndex: 1 })
  })

  it('L14-a · sin base (tarea sin tema) no ofrece «+ Agregar otra pregunta»', () => {
    definirHook({ estado: 'listo', total: 1, preguntas: [enVivo(1)] })
    render(<RevisionEnVivo {...props({ cuerpoParaAgregar: null, fuente: { ...fuenteGenerar, cuerpo: null } as RevisionEnVivoProps['fuente'] })} />)
    expect(screen.queryByRole('button', { name: '+ Agregar otra pregunta' })).toBeNull()
  })

  it('L14-a · el borrador retomado de una tarea armada del Banco sin tema no ofrece pedirle otra a la IA', () => {
    definirHook({ estado: 'inactivo' })
    const fila = { id: 77, teacher_program_id: 3, subject_name: 'Física', borrador: true, questions: [pregunta(1)], selected_topics: [{ id: 'Importadas', name: 'Importadas', delBancoSinElegir: true }] }
    const quiz = tareaDesdeFila(fila)
    expect(cuerpoParaAgregarAlBorrador(quiz, null)).toBeNull()
    expect(cuerpoParaAgregarAlBorrador({ ...quiz, selectedTopics: [{ id: 't1', name: 'Tema 1' }] }, null)).not.toBeNull()
    render(<RevisionEnVivo {...props({ fuente: { tipo: 'borrador', quiz }, cuerpoParaAgregar: cuerpoParaAgregarAlBorrador(quiz, null) })} />)
    expect(screen.getByText('Enunciado 1')).toBeTruthy()
    expect(screen.queryByRole('button', { name: '+ Agregar otra pregunta' })).toBeNull()
  })

  it('+ Agregar otra pregunta pide una sola, sin repetir las que hay', async () => {
    definirHook({ estado: 'listo', total: 1, preguntas: [enVivo(1)] })
    render(<RevisionEnVivo {...props()} />)
    fireEvent.click(screen.getByRole('button', { name: '+ Agregar otra pregunta' }))
    await waitFor(() => expect(llamadas.some((l) => l.url === '/api/generate-quiz')).toBe(true))
    const pedido = llamadas.find((l) => l.url === '/api/generate-quiz')!.cuerpo
    expect(pedido.questionCount).toBe(1)
    expect((pedido.previousQuestions as unknown[]).length).toBe(1)
  })

  it('cada PATCH confirmado avisa a la lista (alCambiar) y al volver también', async () => {
    const p = props()
    definirHook({ estado: 'listo', total: 1, preguntas: [enVivo(1)] })
    const { rerender } = render(<RevisionEnVivo {...p} />)
    await esperar(50)
    await waitFor(() => expect(posts()).toHaveLength(1))
    definirHook({ estado: 'listo', total: 1, preguntas: [{ ...enVivo(1), pregunta: { ...pregunta(1), question: 'Cambiada' } as Question }] })
    rerender(<RevisionEnVivo {...props({ ...p, vivo: hook.current as unknown as GeneracionEnVivo })} />)
    await esperar(ESPERA_DEL_BORRADOR_MS + 50)
    await waitFor(() => expect(p.alCambiar).toHaveBeenCalledTimes(1))

    fireEvent.click(screen.getByRole('button', { name: 'Volver' }))
    await waitFor(() => expect(p.alCerrar).toHaveBeenCalled())
    const ultimo = (p.alCambiar as ReturnType<typeof vi.fn>).mock.calls.at(-1)![0] as TeacherQuiz
    expect(ultimo.id).toBe(77)
    expect(ultimo.questions[0].question).toBe('Cambiada')
  })

  it('rehacer sobre una base desfasada (el PATCH falló) no rehace', async () => {
    const quiz = { id: 77, title: 'G', mode: 'teorico', teacherProgramId: 3, subjectName: 'Física', selectedTopics: [], questionCount: 1, questions: [pregunta(1)], borrador: true } as unknown as TeacherQuiz
    const p = props({ fuente: { tipo: 'borrador', quiz } })
    render(<RevisionEnVivo {...p} />)
    ;(globalThis.fetch as ReturnType<typeof vi.fn>).mockImplementation(async (url: string, init?: RequestInit) => {
      llamadas.push({ url, metodo: init?.method ?? 'GET', cuerpo: {} })
      return { ok: false, status: 500, json: async () => ({}) }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Editar la pregunta 1' }))
    fireEvent.change(screen.getByDisplayValue('Enunciado 1'), { target: { value: 'Editada' } })
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar cambios' }))
    fireEvent.click(screen.getByRole('button', { name: 'Rehacer la pregunta 1' }))
    await waitFor(() => expect(patches().length).toBeGreaterThan(0))
    await esperar(50)
    expect(llamadas.some((l) => l.url.endsWith('/regenerate-question'))).toBe(false)
  })

  it('«Listo: guardar» espera mientras se rehace una pregunta', async () => {
    const quiz = { id: 77, title: 'G', mode: 'teorico', teacherProgramId: 3, subjectName: 'Física', selectedTopics: [], questionCount: 1, questions: [pregunta(1)], borrador: true } as unknown as TeacherQuiz
    render(<RevisionEnVivo {...props({ fuente: { tipo: 'borrador', quiz } })} />)
    expect((screen.getByRole('button', { name: 'Listo: guardar' }) as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Rehacer la pregunta 1' }))
    expect((screen.getByRole('button', { name: 'Listo: guardar' }) as HTMLButtonElement).disabled).toBe(true)
    await waitFor(() => expect((screen.getByRole('button', { name: 'Listo: guardar' }) as HTMLButtonElement).disabled).toBe(false))
  })

  it('lo que cambia después de guardar también se persiste', async () => {
    const p = props()
    definirHook({ estado: 'listo', total: 1, preguntas: [enVivo(1)] })
    const { rerender } = render(<RevisionEnVivo {...p} />)
    await esperar(50)
    await waitFor(() => expect(posts()).toHaveLength(1))
    fireEvent.click(screen.getByRole('button', { name: 'Listo: guardar' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Mandar la tarea' })).toBeTruthy())
    const antes = patches().length
    definirHook({ estado: 'listo', total: 1, preguntas: [{ ...enVivo(1), pregunta: { ...pregunta(1), question: 'Tarde' } as Question }] })
    rerender(<RevisionEnVivo {...props({ ...p, vivo: hook.current as unknown as GeneracionEnVivo })} />)
    await esperar(ESPERA_DEL_BORRADOR_MS + 50)
    await waitFor(() => expect(patches().length).toBe(antes + 1))
  })

  it('si el POST del borrador falla no se reintenta solo: se ofrece «Probar de nuevo»', async () => {
    const p = props()
    ;(globalThis.fetch as ReturnType<typeof vi.fn>).mockImplementation(async (url: string, init?: RequestInit) => {
      llamadas.push({ url, metodo: init?.method ?? 'GET', cuerpo: {} })
      return { ok: false, status: 500, json: async () => ({}) }
    })
    definirHook({ preguntas: [enVivo(1)] })
    const { rerender } = render(<RevisionEnVivo {...p} />)
    await esperar(50)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Probar de nuevo' })).toBeTruthy())
    definirHook({ preguntas: [enVivo(1), enVivo(2)] })
    rerender(<RevisionEnVivo {...props({ ...p, vivo: hook.current as unknown as GeneracionEnVivo })} />)
    await esperar(100)
    expect(posts()).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: 'Probar de nuevo' }))
    await waitFor(() => expect(posts()).toHaveLength(2))
  })

  it('LS76 · si no se puede buscar o crear la materia, el docente ve el aviso de borrador no creado y «Probar de nuevo», sin POST', async () => {
    const p = props({ resolverMateria: async () => { throw new Error('Error al obtener programas') } })
    definirHook({ preguntas: [enVivo(1)] })
    render(<RevisionEnVivo {...p} />)
    await esperar(50)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Probar de nuevo' })).toBeTruthy())
    expect(screen.getAllByText(T.noSePudoGuardar)).toHaveLength(2) // LS118a: el aviso visible y su <Anuncio>
    expect(posts()).toHaveLength(0)
  })

  // ─── La posible pérdida de datos (ux-ui, punto 6) ──────────────────────────
  it('llegan 5 preguntas rápido y se cierra la pestaña ~1 s después: el PATCH final lleva las 5, aunque uno anterior siga en vuelo', async () => {
    colgarPatchSinKeepalive = true
    const p = props()
    definirHook({ total: 5, preguntas: [enVivo(1)] })
    const { rerender } = render(<RevisionEnVivo {...p} />)
    await esperar(50)
    await waitFor(() => expect(posts()).toHaveLength(1))

    definirHook({ estado: 'listo', total: 5, preguntas: [1, 2, 3, 4, 5].map(enVivo) })
    rerender(<RevisionEnVivo {...p} />)
    // Pasa el debounce: sale el PATCH normal y se queda colgado (no llega a confirmarse).
    await esperar(ESPERA_DEL_BORRADOR_MS + 50)
    await waitFor(() => expect(patches()).toHaveLength(1))
    expect(patches()[0].keepalive).toBeFalsy()

    // ~1 s: se cierra la pestaña.
    act(() => {
      window.dispatchEvent(new Event('pagehide'))
    })
    await waitFor(() => expect(patches().filter((l) => l.keepalive)).toHaveLength(1))
    const final = patches().find((l) => l.keepalive)!
    expect((final.cuerpo.questions as unknown[]).length).toBe(5)
    expect(final.url).toBe('/api/teacher/quizzes/77')
  })

  it('si se cierra antes de que salga el debounce, también sale todo, con keepalive', async () => {
    const p = props()
    definirHook({ total: 5, preguntas: [enVivo(1)] })
    const { rerender } = render(<RevisionEnVivo {...p} />)
    await esperar(50)
    await waitFor(() => expect(posts()).toHaveLength(1))
    definirHook({ estado: 'listo', total: 5, preguntas: [1, 2, 3, 4, 5].map(enVivo) })
    rerender(<RevisionEnVivo {...p} />)
    await esperar(300)
    act(() => {
      window.dispatchEvent(new Event('pagehide'))
    })
    await waitFor(() => expect(patches()).toHaveLength(1))
    expect(patches()[0].keepalive).toBe(true)
    expect((patches()[0].cuerpo.questions as unknown[]).length).toBe(5)
  })

  it('el borrador se crea con lo que haya cuando sale el pedido, y con keepalive', async () => {
    const p = props()
    definirHook({ total: 5, preguntas: [enVivo(1)] })
    render(<RevisionEnVivo {...p} />)
    await esperar(50)
    await waitFor(() => expect(posts()).toHaveLength(1))
    expect((globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0][1].keepalive).toBe(true)
  })

  it('avisos al padre que cambian de identidad en cada render no rompen el debounce (un solo PATCH)', async () => {
    definirHook({ total: 5, preguntas: [enVivo(1)] })
    const { rerender } = render(<RevisionEnVivo {...props({ alCambiar: vi.fn(), alCrearBorrador: vi.fn() })} />)
    await esperar(50)
    await waitFor(() => expect(posts()).toHaveLength(1))
    for (const n of [2, 3, 4, 5]) {
      definirHook({ total: 5, preguntas: [1, 2, 3, 4, 5].slice(0, n).map(enVivo) })
      rerender(<RevisionEnVivo {...props({ alCambiar: vi.fn(), alCrearBorrador: vi.fn() })} />)
      await esperar(100)
    }
    expect(patches()).toHaveLength(0)
    await esperar(ESPERA_DEL_BORRADOR_MS)
    await waitFor(() => expect(patches()).toHaveLength(1))
    expect((patches()[0].cuerpo.questions as unknown[]).length).toBe(5)
  })

  // ─── Borrar con «Deshacer» ────────────────────────────────────────────────
  const tresGuardadas = () =>
    ({ id: 77, title: 'G', mode: 'teorico', teacherProgramId: 3, subjectName: 'Física', selectedTopics: [], questionCount: 3, questions: [pregunta(1), pregunta(2), pregunta(3)], borrador: true }) as unknown as TeacherQuiz

  it('borrar deja «Pregunta quitada. Deshacer» unos segundos y recién ahí se borra y se guarda', async () => {
    render(<RevisionEnVivo {...props({ fuente: { tipo: 'borrador', quiz: tresGuardadas() } })} />)
    fireEvent.click(screen.getByRole('button', { name: 'Quitar la pregunta 2' }))
    expect(screen.getByText(/Pregunta quitada\./)).toBeTruthy()
    expect(screen.queryByText('Enunciado 2')).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Deshacer' }))
    await esperar(ESPERA_DE_DESHACER_MS - 500)
    expect(screen.getByRole('button', { name: 'Deshacer' })).toBeTruthy()
    expect(patches()).toHaveLength(0)

    await esperar(500 + ESPERA_DEL_BORRADOR_MS + 50)
    await waitFor(() => expect(patches()).toHaveLength(1))
    expect((patches()[0].cuerpo.questions as { id: string }[]).map((q) => q.id)).toEqual(['q1', 'q3'])
    expect(screen.queryByRole('button', { name: 'Deshacer' })).toBeNull()
  })

  it('«Deshacer» devuelve la pregunta y no guarda nada', async () => {
    render(<RevisionEnVivo {...props({ fuente: { tipo: 'borrador', quiz: tresGuardadas() } })} />)
    fireEvent.click(screen.getByRole('button', { name: 'Quitar la pregunta 2' }))
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }))
    expect(screen.getByText('Enunciado 2')).toBeTruthy()
    await esperar(ESPERA_DE_DESHACER_MS + ESPERA_DEL_BORRADOR_MS)
    expect(patches()).toHaveLength(0)
    expect(screen.getByText('Enunciado 2')).toBeTruthy()
  })

  it('«Listo: guardar» con un borrado pendiente guarda sin esa pregunta', async () => {
    render(<RevisionEnVivo {...props({ fuente: { tipo: 'borrador', quiz: tresGuardadas() } })} />)
    fireEvent.click(screen.getByRole('button', { name: 'Quitar la pregunta 1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Listo: guardar' }))
    await waitFor(() => expect(patches().some((l) => l.cuerpo.borrador === false)).toBe(true))
    const cierre = patches().find((l) => l.cuerpo.borrador === false)!
    expect((cierre.cuerpo.questions as { id: string }[]).map((q) => q.id)).toEqual(['q2', 'q3'])
  })

  it('al vencer el plazo, si el foco se perdió pasa a la siguiente pregunta', async () => {
    render(<RevisionEnVivo {...props({ fuente: { tipo: 'borrador', quiz: tresGuardadas() } })} />)
    fireEvent.click(screen.getByRole('button', { name: 'Quitar la pregunta 1' }))
    await esperar(ESPERA_DE_DESHACER_MS + 50)
    await waitFor(() => expect(document.activeElement?.getAttribute('data-titulo-de')).toBe('q2'), { timeout: 5000 })
  })

  // ─── Foco y anuncios ──────────────────────────────────────────────────────
  const anuncioDeAccion = () => document.querySelector('[data-anuncio-de-accion]')!.textContent

  it('rehacer: el foco va al título de la pregunta rehecha y se anuncia', async () => {
    render(<RevisionEnVivo {...props({ fuente: { tipo: 'borrador', quiz: tresGuardadas() } })} />)
    fireEvent.click(screen.getByRole('button', { name: 'Rehacer la pregunta 2' }))
    await waitFor(() => expect(anuncioDeAccion()).toBe('Pregunta 2 rehecha'), { timeout: 5000 })
    await waitFor(() => expect(document.activeElement?.getAttribute('data-titulo-de')).toBe('q2'), { timeout: 5000 })
    expect(document.activeElement?.textContent).toBe('Pregunta 2')
  })

  it('agregar: el foco va a la nueva y se anuncia', async () => {
    render(<RevisionEnVivo {...props({ fuente: { tipo: 'borrador', quiz: tresGuardadas() } })} />)
    fireEvent.click(screen.getByRole('button', { name: '+ Agregar otra pregunta' }))
    await waitFor(() => expect(anuncioDeAccion()).toBe('Agregamos la pregunta 4'), { timeout: 5000 })
    await waitFor(() => expect(document.activeElement?.textContent).toBe('Pregunta 4'), { timeout: 5000 })
  })

  it('borrar: se anuncia «Pregunta N quitada»', () => {
    render(<RevisionEnVivo {...props({ fuente: { tipo: 'borrador', quiz: tresGuardadas() } })} />)
    fireEvent.click(screen.getByRole('button', { name: 'Quitar la pregunta 3' }))
    expect(anuncioDeAccion()).toMatch(/^Pregunta 3 quitada/)
  })

  // ─── Cerrar la pestaña mientras se genera ─────────────────────────────────
  it('generando y sin borrador todavía: cerrar la pestaña pide confirmación; con borrador, no', async () => {
    definirHook({ total: 5, preguntas: [] })
    const { rerender } = render(<RevisionEnVivo {...props()} />)
    const antes = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(antes)
    expect(antes.defaultPrevented).toBe(true)

    definirHook({ total: 5, preguntas: [enVivo(1)] })
    rerender(<RevisionEnVivo {...props()} />)
    await esperar(50)
    await waitFor(() => expect(posts()).toHaveLength(1))
    const despues = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(despues)
    expect(despues.defaultPrevented).toBe(false)
  })
})

describe('EQB15.1 · ids de pregunta sin repetir', () => {
  it('la agregada no usa el «q1» que devuelve la generación', async () => {
    const respuesta = { ...pregunta(7), id: 'q1' } as Question
    vi.mocked(fetch).mockImplementation(async (url) => ({ ok: true, status: 200, json: async () => (String(url) === '/api/generate-quiz' ? { questions: [respuesta] } : {}) }) as Response)
    definirHook({ estado: 'listo', total: 1, preguntas: [enVivo(1)] })
    render(<RevisionEnVivo {...props()} />)
    fireEvent.click(screen.getByRole('button', { name: '+ Agregar otra pregunta' }))
    await waitFor(() => expect(hook.current.agregar).toHaveBeenCalled())
    const agregada = (hook.current.agregar as ReturnType<typeof vi.fn>).mock.calls[0][0] as Question
    expect(agregada.id).not.toBe('q1')
    expect(agregada.id).toMatch(/^q-/)
  })

  it('un borrador viejo con dos «q1» se abre con ids propios y así se guarda', async () => {
    const repetidas = [pregunta(1), { ...pregunta(2), id: pregunta(1).id }] as Question[]
    const quiz = { id: 77, title: 'T', mode: 'teorico', status: 'saved', questions: repetidas, borrador: true, teacherProgramId: 3 } as unknown as TeacherQuiz
    render(<RevisionEnVivo {...props({ fuente: { tipo: 'borrador', quiz } })} />)
    fireEvent.click(screen.getByRole('button', { name: 'Listo: guardar' }))
    await waitFor(() => expect(patches()).toHaveLength(1))
    const ids = (patches()[0].cuerpo.questions as Question[]).map((q) => q.id)
    expect(new Set(ids).size).toBe(2)
  })
})

describe('L47 · C589, navegar mientras genera', () => {
  it('mientras genera queda registrado (también con el borrador ya creado) y al terminar se suelta', async () => {
    definirHook({ preguntas: [enVivo(1)] })
    const { rerender, unmount } = render(<RevisionEnVivo {...props()} />)
    await esperar(50)
    expect(posts().length).toBe(1)
    expect(registroDeCambios.motivo()).toBe('generando')

    definirHook({ estado: 'listo', preguntas: [enVivo(1)] })
    rerender(<RevisionEnVivo {...props()} />)
    expect(registroDeCambios.motivo()).toBeNull()

    definirHook({ estado: 'generando' })
    rerender(<RevisionEnVivo {...props()} />)
    unmount()
    expect(registroDeCambios.motivo()).toBeNull()
  })
})

describe('RevisionEnVivo · C587', () => {
  it('si el server no deja guardar, el aviso dice por qué', async () => {
    const quiz = { id: 77, title: 'G', mode: 'teorico', teacherProgramId: 3, subjectName: 'Física', selectedTopics: [], questionCount: 1, questions: [pregunta(1)], borrador: true } as unknown as TeacherQuiz
    render(<RevisionEnVivo {...props({ fuente: { tipo: 'borrador', quiz } })} />)
    ;(globalThis.fetch as ReturnType<typeof vi.fn>).mockImplementation(async () => ({ ok: false, status: 400, json: async () => ({ error: 'Pregunta 1: completá el enunciado.' }) }))
    fireEvent.click(screen.getByRole('button', { name: 'Listo: guardar' }))
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: T.noSePudoGuardar, description: 'Pregunta 1: completá el enunciado.' })))
  })
})
