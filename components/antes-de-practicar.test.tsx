// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }), signIn: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }), usePathname: () => '/aulas', useSearchParams: () => new URLSearchParams('') }))
vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => 'guest_ana' }))
const quien = vi.hoisted(() => ({ conocido: 'guest_ana' as string | null, pedir: async (): Promise<string | null> => 'guest_ana' }))
vi.mock('@/lib/viewer-cliente', () => ({ viewerIdConocido: () => quien.conocido, obtenerViewerId: () => quien.pedir() }))

import { useAntesDePracticar } from './antes-de-practicar'
import { RepasarHoy } from './alumno/repasar-hoy'
import { PracticarTema } from './alumno/practicar-tema'
import { PracticaExtra } from './alumno/practica-extra'
import { armarBorrador, cargarBorrador, guardarBorrador } from '@/lib/borrador-cuestionario'
import { useAppStore } from '@/lib/store'
import { CUESTIONARIO_EMPEZADO as E, MIS_TAREAS_ALUMNO, PRACTICA_EXTRA, REPASO } from '@/lib/textos'
import type { Answer, Question, QuizConfig, StudentClassroom } from '@/lib/types'

const p = (texto: string) => ({ id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'T', question: texto, explanation: '', options: ['uno', 'dos'], correctAnswer: 0 }) as unknown as Question
const vieja = { subject: 'classroom-3', subjectName: 'Historia', topics: [], mode: 'practico', questionCount: 2 } as unknown as QuizConfig
const aMedias = () => {
  const respuesta = { type: 'multiple_choice', questionId: 'q1', questionText: 'La vieja', options: ['uno', 'dos'], selectedAnswer: 0, correctAnswer: 0, isCorrect: true, topic: 't1', topicName: 'T' } as unknown as Answer
  const b = armarBorrador({ config: vieja, questions: [p('La vieja'), { ...p('La otra'), id: 'q2' }], answers: [respuesta], currentIndex: 1, startedAt: '2026-12-27T10:00:00.000Z' }, { ahora: new Date() })!
  guardarBorrador(window.localStorage, 'guest_ana', b)
}
const guardado = () => cargarBorrador(window.localStorage, 'guest_ana', 'practica')
const boton = (name: string | RegExp) => screen.getByRole('button', { name })
const click = (name: string | RegExp) => act(async () => void fireEvent.click(boton(name)))
const enCurso = () => useAppStore.getState().currentQuiz.questions.map((q) => q.question)
let pedidos: string[]

beforeEach(() => {
  quien.conocido = 'guest_ana'
  window.localStorage.clear()
  pedidos = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    pedidos.push(`${init?.method ?? 'GET'} ${url.split('?')[0]}`)
    return new Response(JSON.stringify(url.includes('practica-extra') ? { disponible: true, restantes: 3 } : {}))
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  act(() => useAppStore.getState().resetQuiz())
})

const repaso = () => render(<RepasarHoy inicial={[p('Del repaso')]} />)

describe('EQC15.4 · empezar otra práctica no pisa la que quedó a medias', () => {
  it('sin nada a medias empieza directo', async () => {
    repaso()
    await click(REPASO.empezar)
    expect(enCurso()).toEqual(['Del repaso'])
    expect(screen.queryByTestId('retomar-cuestionario')).toBeNull()
  })

  it('«Seguir donde estaba» abre la que había', async () => {
    aMedias()
    repaso()
    await click(REPASO.empezar)
    expect(screen.getByTestId('retomar-cuestionario')).toBeTruthy()
    expect(useAppStore.getState().activeView).not.toBe('quiz')
    await click(E.seguir)
    expect(enCurso()).toEqual(['La vieja', 'La otra'])
  })

  it('Esc es «Salir»: cierra el aviso, no empieza nada y conserva la guardada', async () => {
    aMedias()
    repaso()
    await click(REPASO.empezar)
    act(() => void fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' }))
    expect(screen.queryByTestId('retomar-cuestionario')).toBeNull()
    expect(guardado()).toBeTruthy()
    expect(enCurso()).toEqual([])
  })

  it('Esc en la confirmación de «Empezar de nuevo» cierra solo la confirmación', async () => {
    aMedias()
    repaso()
    await click(REPASO.empezar)
    await click(E.empezarDeNuevo)
    await act(async () => void fireEvent.keyDown(boton(E.confirmar.si), { key: 'Escape' }))
    expect(screen.queryByRole('button', { name: E.confirmar.si })).toBeNull()
    expect(screen.getByTestId('retomar-cuestionario')).toBeTruthy()
  })

  it('si se fue de la pantalla mientras se averiguaba quién mira, no empieza sola', async () => {
    aMedias()
    quien.conocido = null
    let llega!: (id: string | null) => void
    quien.pedir = () => new Promise((r) => (llega = r))
    const { unmount } = repaso()
    await click(REPASO.empezar)
    unmount()
    await act(async () => llega(null))
    expect(enCurso()).toEqual([])
    quien.pedir = async () => 'guest_ana'
  })

  it('«Empezar de nuevo» confirma, la descarta y empieza la elegida', async () => {
    aMedias()
    repaso()
    await click(REPASO.empezar)
    await click(E.empezarDeNuevo)
    await click(E.confirmar.si)
    expect(guardado()).toBeNull()
    expect(enCurso()).toEqual(['Del repaso'])
    expect(screen.queryByTestId('retomar-cuestionario')).toBeNull()
  })

  it('«Salir» no toca nada, y el próximo intento vuelve a preguntar', async () => {
    aMedias()
    repaso()
    await click(REPASO.empezar)
    await click(E.salir)
    expect(screen.queryByTestId('retomar-cuestionario')).toBeNull()
    expect(guardado()).not.toBeNull()
    expect(enCurso()).toEqual([])
    await click(REPASO.empezar)
    expect(screen.getByTestId('retomar-cuestionario')).toBeTruthy()
  })

  it('un tema del grupo no pide nada antes de elegir', async () => {
    aMedias()
    const grupo = { id: 3, subjectName: 'Matemática', nivel: 'Secundario', grado: '4to Año', teacherProgramId: 7, units: [], assignments: [] } as unknown as StudentClassroom
    render(<PracticarTema classroom={grupo} tema={{ id: 't1', name: 'Ecuaciones' }} />)
    await click(MIS_TAREAS_ALUMNO.secciones.practicarTema('Ecuaciones'))
    expect(screen.getByTestId('retomar-cuestionario')).toBeTruthy()
    expect(pedidos).toEqual([])
  })

  it('la práctica extra no reserva (no gasta una del día) antes de elegir', async () => {
    aMedias()
    render(<PracticaExtra asignacionId={12} />)
    await waitFor(() => boton(PRACTICA_EXTRA.boton))
    await click(PRACTICA_EXTRA.boton)
    expect(screen.getByTestId('retomar-cuestionario')).toBeTruthy()
    expect(pedidos.filter((x) => x.startsWith('POST'))).toEqual([])
  })

  it('lo que haya guardado de otra persona no cuenta', async () => {
    aMedias()
    window.localStorage.clear()
    const empezar = vi.fn()
    function Prueba() {
      const { antes, aviso } = useAntesDePracticar()
      return <><button onClick={() => antes(empezar)}>ir</button>{aviso}</>
    }
    window.localStorage.setItem('maestria:borrador:guest_otra:practica', '{}')
    render(<Prueba />)
    await click('ir')
    expect(empezar).toHaveBeenCalledTimes(1)
  })
})

describe('EQC15.4 · mientras se averigua quién mira', () => {
  const empezar = vi.fn()
  function Prueba() {
    const { antes, aviso } = useAntesDePracticar()
    return <><button onClick={() => antes(empezar)}>ir</button>{aviso}</>
  }
  const preparar = (pedir: () => Promise<string | null>) => {
    empezar.mockClear()
    window.localStorage.setItem('maestria:borrador:guest_otra:practica', '{}')
    quien.conocido = null
    quien.pedir = pedir
    render(<Prueba />)
  }

  it('dos toques seguidos empiezan una sola vez, y después se puede volver a tocar', async () => {
    let contestar: (id: string) => void = () => {}
    const promesa = new Promise<string>((r) => (contestar = r))
    preparar(() => promesa)
    await click('ir')
    await click('ir')
    await act(async () => contestar('guest_ana'))
    expect(empezar).toHaveBeenCalledTimes(1)
    await click('ir')
    expect(empezar).toHaveBeenCalledTimes(2)
  })

  it('si el pedido se cuelga, a los pocos segundos sigue; y la respuesta tardía no empieza otra', async () => {
    vi.useFakeTimers()
    try {
      let contestar: (id: string) => void = () => {}
      preparar(() => new Promise<string>((r) => (contestar = r)))
      fireEvent.click(boton('ir'))
      await act(async () => void (await vi.advanceTimersByTimeAsync(5000)))
      expect(empezar).toHaveBeenCalledTimes(1)
      await act(async () => contestar('guest_ana'))
      expect(empezar).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })
})
