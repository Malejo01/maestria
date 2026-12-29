// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'

/** EQC1.10 · Los resultados de una tarea dicen lo que guardó el servidor cuando llega su corrección. */
const m = vi.hoisted(() => ({ estado: undefined as unknown, lanzar: vi.fn(), crear: vi.fn() }))
vi.mock('canvas-confetti', () => ({ default: Object.assign(m.lanzar, { create: m.crear }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/hooks/use-pendientes-de-guardado', () => ({
  usePendientesDeGuardado: () => ({ cola: { mirar: () => () => {}, estado: () => m.estado, encolar: () => true, suscribir: () => () => {}, reintentarTodos: () => {} }, viewerId: 'guest_ana' }),
}))
vi.mock('@/components/alumno/practica-extra', () => ({ PracticaExtra: () => null }))

import { ResultsScreen } from './results-screen'
import { useAppStore } from '@/lib/store'
import { CODIGO_TAREA_CAMBIADA, ColaDeGuardado, enviarPendiente } from '@/lib/guardado-pendiente'
import type { Answer, CorreccionDelServidor, Question, QuizConfig } from '@/lib/types'
import { dejarPasar } from '@/tests/lib/turnos'

const q = (id: string): Question => ({ id, type: 'multiple_choice', topic: 't1', topicName: 'T', question: `Pregunta ${id}`, explanation: '', options: ['uno', 'dos'] }) as unknown as Question
/** Como queda en el navegador una respuesta de tarea: sin la clave si «Verificar» no tuvo red. */
const respuesta = (id: string, sinRed: boolean) =>
  ({ questionId: id, type: 'multiple_choice', options: ['uno', 'dos'], selectedAnswer: 1, correctAnswer: sinRed ? undefined : 1, isCorrect: !sinRed, ...(sinRed ? { gradingStatus: 'ungraded' } : {}), questionText: `Pregunta ${id}`, topic: 't1', topicName: 'T', explanation: '' }) as unknown as Answer

const respuestas = [respuesta('a', false), respuesta('b', true), respuesta('c', true)]
const CORRECCION: CorreccionDelServidor = { nota: 6.67, correctas: 2, total: 3, sinCalificar: 0, preguntas: { b: 'bien', c: 'mal' } }

function dibujar(lista = respuestas, startedAt: string | null = null, extra: Partial<QuizConfig> = {}) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
  const config = { subject: 's', subjectName: 'Mate', topics: [{ id: 't1', name: 'T' }], mode: 'practico', questionCount: lista.length, assignmentId: 3, ...extra } as unknown as QuizConfig
  act(() => useAppStore.setState({ currentQuiz: { config, questions: lista.map((r) => q(r.questionId)), currentIndex: 0, answers: lista, startedAt } }))
  return render(<ResultsScreen />)
}
const llega = (ver: ReturnType<typeof dibujar>, correccion?: CorreccionDelServidor) => {
  m.estado = { tipo: 'guardado', quizAttemptId: 1, ...(correccion ? { correccion } : {}) }
  act(() => useAppStore.setState((s) => ({ currentQuiz: { ...s.currentQuiz } })))
  ver.rerender(<ResultsScreen key="misma" />)
}
const aviso = () => document.querySelector('[data-resultado-actualizado]')?.textContent ?? ''

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  m.estado = undefined
  m.lanzar.mockClear()
  m.crear.mockClear()
  act(() => useAppStore.getState().resetQuiz())
  act(() => useAppStore.setState((s) => ({ userProgress: { ...s.userProgress, weakPoints: [] } })))
})

describe('ResultsScreen · EQC1.10', () => {
  it('sin guardar (sin red) queda lo de hoy', () => {
    m.estado = { tipo: 'sin-conexion' }
    dibujar()
    expect(screen.getByText('Por ahora: 1 de 1 bien en lo corregido; faltan 2 que corrige tu docente')).toBeTruthy()
    expect(aviso()).toBe('')
  })

  it('la pregunta que el docente sacó mientras se rendía no se lista como error ni entra en «A reforzar»', () => {
    m.estado = { tipo: 'guardado', quizAttemptId: 1, correccion: { nota: 10, correctas: 2, total: 2, sinCalificar: 0, preguntas: { b: 'bien', c: 'quitada' } } }
    dibujar(respuestas, 'sacada')
    expect(screen.getByText('2 de 2 correctas')).toBeTruthy()
    expect(screen.queryByText('Pregunta c')).toBeNull()
    expect(screen.queryByRole('button', { name: /1\s*incorrectas/i })).toBeNull()
    expect(useAppStore.getState().userProgress.weakPoints).toEqual([])
  })

  it('EQE5.2: la que «no cuenta» se dice aparte, sale de las dos listas y no entra en «A reforzar»', () => {
    m.estado = { tipo: 'guardado', quizAttemptId: 1, correccion: { nota: 10, correctas: 2, total: 2, sinCalificar: 0, preguntas: { b: 'bien', c: 'no-cuenta' } } }
    dibujar(respuestas, 'no-cuenta')
    const aparte = document.querySelector('[data-no-cuentan]')!
    expect(aparte.textContent).toContain('Tu profe decidió que esta pregunta no cuenta en la nota:')
    expect(aparte.textContent).toContain('Pregunta c')
    expect(screen.getByText('2 de 2 correctas')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /1\s*incorrectas/i })).toBeNull()
    expect(useAppStore.getState().userProgress.weakPoints).toEqual([])
  })

  it('con la corrección: nota, encabezado y contadores del servidor, y se avisa una vez', () => {
    m.estado = { tipo: 'guardado', quizAttemptId: 1, correccion: CORRECCION }
    dibujar()
    expect(screen.getByText('6,7')).toBeTruthy()
    expect(screen.getByText('2 de 3 correctas')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/Por ahora|que corrige tu docente|espera/i)
    expect(screen.getByRole('button', { name: /2\s*correctas/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /1\s*incorrectas/i })).toBeTruthy()
    expect(document.querySelectorAll('[data-resultado-actualizado]')).toHaveLength(1)
    expect(aviso()).toContain('6,7 de 10')
    expect(document.querySelector('[data-resultado-actualizado]')!.getAttribute('role')).toBe('status')
  })

  it('las tarjetas de esas preguntas no muestran una respuesta correcta que el navegador no tiene', () => {
    m.estado = { tipo: 'guardado', correccion: CORRECCION }
    dibujar()
    fireEvent.click(screen.getByRole('button', { name: /incorrectas/i }))
    expect(screen.getByText('Pregunta c')).toBeTruthy()
    expect(document.body.textContent).toContain('B) dos')
    expect(document.body.textContent).not.toMatch(/Correcta:|undefined|NaN/)
    expect(screen.queryByRole('button', { name: /error/i })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /correctas/i, expanded: false }))
    expect(screen.getByText('Pregunta b')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/undefined|NaN/)
  })

  it('llega después de dibujar y la nota pasa a aprobada: no se festeja de nuevo', async () => {
    const tres = [respuesta('a', false), respuesta('b', true)]
    const ver = dibujar(tres)
    llega(ver, { nota: 10, correctas: 2, total: 2, sinCalificar: 0, preguntas: { b: 'bien' } })
    await act(async () => {
      await dejarPasar(30)
    })
    expect(screen.getByText('2 de 2 correctas')).toBeTruthy()
    expect(m.crear).not.toHaveBeenCalled()
    expect(m.lanzar).not.toHaveBeenCalled()
  })

  it('si no cambia nada, no se anuncia', () => {
    m.estado = { tipo: 'guardado', correccion: { nota: 10, correctas: 1, total: 1, sinCalificar: 0, preguntas: {} } }
    dibujar([respuesta('a', false)])
    expect(aviso()).toBe('')
  })
})

describe('EQC1.10 · la corrección viaja por la cola de guardado', () => {
  const pendiente = { clientAttemptId: 'x', cuerpo: {}, creadoEl: '' }
  it('enviarPendiente la lee de la respuesta', async () => {
    const r = await enviarPendiente(async () => new Response(JSON.stringify({ quizAttemptId: 5, correccion: CORRECCION })), pendiente)
    expect(r).toEqual({ tipo: 'guardado', quizAttemptId: 5, correccion: CORRECCION })
  })
  it('una respuesta sin ella, o mal formada, queda como siempre', async () => {
    const r = await enviarPendiente(async () => new Response(JSON.stringify({ quizAttemptId: 5, correccion: { nota: 'x' } })), pendiente)
    expect(r).toEqual({ tipo: 'guardado', quizAttemptId: 5 })
  })
})

describe('ResultsScreen · EQC1.10 · cuentas y aviso', () => {
  const guardado = (correccion: CorreccionDelServidor) => (m.estado = { tipo: 'guardado', correccion })

  it('usa el total y los sin calificar del servidor', () => {
    guardado({ nota: 2.5, correctas: 1, total: 4, sinCalificar: 1, preguntas: {} })
    dibujar([respuesta('a', false)])
    expect(screen.getByText('Por ahora: 1 de 3 bien en lo corregido; falta 1 que corrige tu docente')).toBeTruthy()
  })

  it('si faltaba algo, lo dice; si cambió por otra cosa, no inventa el motivo', () => {
    guardado(CORRECCION)
    dibujar()
    expect(aviso()).toBe('Al guardar corregimos lo que faltaba: tu nota es 6,7 de 10.')
    cleanup()
    guardado({ nota: 0, correctas: 0, total: 1, sinCalificar: 0, preguntas: { a: 'mal' } })
    dibujar([respuesta('a', false)])
    expect(aviso()).toBe('Actualizamos tu resultado con lo que quedó guardado: tu nota es 0,0 de 10.')
  })

  it('una que el navegador ya tenía corregida y cambió conserva su «Correcta:»', () => {
    guardado({ nota: 0, correctas: 0, total: 1, sinCalificar: 0, preguntas: { a: 'mal' } })
    dibujar([respuesta('a', false)])
    fireEvent.click(screen.getByRole('button', { name: /incorrectas/i }))
    expect(screen.getByText('Pregunta a')).toBeTruthy()
    expect(document.body.textContent).toContain('Correcta:')
  })
})

describe('ResultsScreen · EQC1.10 · «A reforzar»', () => {
  const debiles = () => useAppStore.getState().userProgress.weakPoints

  it('la que al guardar resulta mal se suma una sola vez, aunque la pantalla se monte de nuevo', () => {
    m.estado = { tipo: 'guardado', correccion: CORRECCION }
    dibujar(respuestas, '2026-12-26T10:00:00Z')
    expect(debiles()).toMatchObject([{ topic: 't1', topicName: 'T', subject: 'Mate', count: 1 }])
    cleanup()
    render(<ResultsScreen />)
    expect(debiles()[0].count).toBe(1)
  })

  it('sin corrección (diagnóstico o sin red) no se suma nada', () => {
    m.estado = { tipo: 'guardado' }
    dibujar(respuestas, '2026-12-26T11:00:00Z')
    expect(debiles()).toEqual([])
  })
})

describe('EQC1.13 · una pregunta verificada como mal y sacada después sale de «A reforzar»', () => {
  const debiles = () => useAppStore.getState().userProgress.weakPoints
  const mal = (id: string) => ({ ...respuesta(id, false), isCorrect: false }) as Answer
  /** Lo que hizo `finishQuiz` antes de guardar: una vez por cada error confirmado. */
  const sumadas = (veces: number) => act(() => Array.from({ length: veces }, () => useAppStore.getState().addWeakPoint('t1', 'T', 'Mate')))

  it('resta solo la sacada, una sola vez', () => {
    sumadas(2)
    m.estado = { tipo: 'guardado', correccion: { nota: 0, correctas: 0, total: 1, sinCalificar: 0, preguntas: { c: 'quitada' } } }
    dibujar([mal('a'), mal('c')], '2026-12-26T12:00:00Z')
    expect(debiles()).toMatchObject([{ topic: 't1', count: 1 }])
    cleanup()
    render(<ResultsScreen />)
    expect(debiles()[0].count).toBe(1)
  })

  it('si era el único error del tema, el tema se va', () => {
    sumadas(1)
    m.estado = { tipo: 'guardado', correccion: { nota: 10, correctas: 1, total: 1, sinCalificar: 0, preguntas: { c: 'quitada' } } }
    dibujar([respuesta('a', false), mal('c')], '2026-12-26T13:00:00Z')
    expect(debiles()).toEqual([])
  })

  it('si no se guardó porque sacaron todo lo que contestó, no queda nada de este intento', () => {
    sumadas(3)
    m.estado = { tipo: 'error', mensaje: 'Tu docente cambió esta tarea', codigo: CODIGO_TAREA_CAMBIADA }
    dibujar([mal('a'), mal('c')], '2026-12-26T14:00:00Z')
    expect(debiles()).toMatchObject([{ topic: 't1', count: 1 }])
    expect(screen.getByText('No se pudo guardar: Tu docente cambió esta tarea')).toBeTruthy()
  })

  it.each([
    ['verificadas', [respuesta('a', false)]],
    ['sin corregir', [respuesta('b', true)]],
  ])('EQC1.14 · si la tarea cambió, ni nota ni «Tarea entregada» (%s)', (_, lista) => {
    m.estado = { tipo: 'error', mensaje: 'Tu docente cambió esta tarea', codigo: CODIGO_TAREA_CAMBIADA }
    dibujar(lista, '2026-12-26T16:00:00Z')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Este intento no quedó registrado')
    expect(screen.queryByRole('button', { name: /correctas/i })).toBeNull()
    expect(document.body.textContent).not.toMatch(/\/10|Tarea entregada|esté corregida|que tu docente la corrija/)
  })

  it('EQC1.14 · un diagnóstico que no quedó registrado no agradece la entrega: lo dice', () => {
    m.estado = { tipo: 'error', mensaje: 'Tu docente cambió esta tarea', codigo: CODIGO_TAREA_CAMBIADA }
    dibujar([respuesta('b', true)], '2026-12-26T17:00:00Z', { devolucion: 'al_final' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Este intento no quedó registrado')
    expect(screen.getByText('No se pudo guardar: Tu docente cambió esta tarea')).toBeTruthy()
  })

  it('otro error de guardado no resta nada', () => {
    sumadas(1)
    m.estado = { tipo: 'error', mensaje: 'Vencida' }
    dibujar([mal('c')], '2026-12-26T15:00:00Z')
    expect(debiles()[0].count).toBe(1)
  })
})

describe('EQC1.13 · la cola ante una tarea cambiada', () => {
  it('no reintenta, no deja pendiente y conserva el motivo', async () => {
    const guardados = new Map<string, string>()
    const almacen = { getItem: (k: string) => guardados.get(k) ?? null, setItem: (k: string, v: string) => void guardados.set(k, v), removeItem: (k: string) => void guardados.delete(k), key: (i: number) => [...guardados.keys()][i] ?? null, get length() { return guardados.size } }
    const reintentar = vi.fn()
    const pedir = vi.fn(async () => new Response(JSON.stringify({ error: 'Cambió', codigo: CODIGO_TAREA_CAMBIADA }), { status: 409 }))
    const cola = new ColaDeGuardado('u1', { almacen, fetch: pedir as unknown as typeof fetch, setTimeout: reintentar, clearTimeout: () => {}, ahora: () => new Date() })
    cola.encolar('x', {})
    await vi.waitFor(() => expect(cola.estado('x')?.tipo).toBe('error'))
    expect(cola.estado('x')).toEqual({ tipo: 'error', mensaje: 'Cambió', codigo: CODIGO_TAREA_CAMBIADA })
    expect(guardados.size).toBe(0)
    expect(reintentar).not.toHaveBeenCalled()
    cola.reintentarTodos()
    expect(pedir).toHaveBeenCalledTimes(1)
  })
})

describe('EQC7.2 · los adornos no pisan el aviso de la nota corregida', () => {
  const adornos = () => document.querySelectorAll('.lucide-sparkles.absolute').length
  it('con aviso no se dibujan; sin aviso, sí', () => {
    m.estado = { tipo: 'guardado', correccion: { nota: 10, correctas: 3, total: 3, sinCalificar: 0, preguntas: { b: 'bien', c: 'bien' } } }
    dibujar(respuestas, '2026-12-26T16:00:00Z')
    expect(aviso()).not.toBe('')
    expect(adornos()).toBe(0)
    cleanup()
    m.estado = { tipo: 'guardado' }
    dibujar([respuesta('a', false)], '2026-12-26T17:00:00Z')
    expect(adornos()).toBe(2)
  })
})
