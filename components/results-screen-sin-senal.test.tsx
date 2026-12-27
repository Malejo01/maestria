// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'

/** EQD3.1 · Sin señal, la pantalla de resultados no dice «entregada»: lo que terminaste todavía no se mandó. */
const confeti = vi.hoisted(() => Object.assign(vi.fn(), { create: (): unknown => confeti }))
const viewer = vi.hoisted(() => ({ id: 'u1' }))
vi.mock('canvas-confetti', () => ({ default: confeti }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => viewer.id }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: 'ALUMNO' } }, status: 'authenticated' }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/components/alumno/practica-extra', () => ({ PracticaExtra: () => null }))

import { ResultsScreen } from './results-screen'
import { useAppStore } from '@/lib/store'
import { DIAGNOSTICO_TERMINADO, GUARDADO_DEL_RESULTADO, MI_PROGRESO, PANTALLA_DE_RESULTADOS as PR } from '@/lib/textos'
import type { Answer, QuizConfig, Question } from '@/lib/types'

const pregunta = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: '¿Cuánto es 1/2 + 1/2?', explanation: 'Un entero.', options: ['0', '1', '2', '3'], correctAnswer: 1 } as Question
const bien = { questionId: 'q1', type: 'multiple_choice', selectedAnswer: 1, correctAnswer: 1, isCorrect: true, questionText: pregunta.question, topic: 't1', topicName: 'Fracciones' } as unknown as Answer
const sinVerificar = { ...bien, isCorrect: false, gradingStatus: 'ungraded' } as unknown as Answer
const practica = { subject: 'mat', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 1 } as unknown as QuizConfig
const tarea = { ...practica, assignmentId: 30, classroomId: 4 } as QuizConfig

let haySenal = false
let rechazo = false
const pedir = vi.fn(async (url: unknown) => {
  if (!haySenal) throw new TypeError('Failed to fetch')
  if (rechazo) return new Response(JSON.stringify({ error: 'No te quedan intentos' }), { status: 400 })
  return new Response(JSON.stringify(String(url).includes('quiz') ? { id: 1 } : {}), { status: 200 })
})

let corrida = 0
function mostrar(config: QuizConfig, respuesta: Answer) {
  corrida += 1
  act(() => {
    useAppStore.setState({ currentQuiz: { config: { ...config, duenio: viewer.id }, questions: [pregunta], currentIndex: 0, answers: [respuesta], startedAt: `2026-12-27T15:00:${String(corrida).padStart(2, '0')}.000Z` } })
  })
  return render(<ResultsScreen />)
}
const titulo = () => screen.getByRole('heading', { level: 1 }).textContent
const volveLaSenal = () => act(async () => {
  haySenal = true
  window.dispatchEvent(new Event('online'))
})

beforeEach(() => {
  haySenal = false
  rechazo = false
  // Una cola por persona: cada prueba es otra.
  viewer.id = `u${corrida + 100}`
  localStorage.clear()
  vi.stubGlobal('fetch', pedir)
})
afterEach(() => {
  cleanup()
  act(() => useAppStore.getState().resetQuiz())
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('EQD3.1 · una tarea que todavía no se mandó', () => {
  it('sin nada corregido: «Falta mandar tu tarea», sin «entregada» ni «Espera que tu docente la corrija»', async () => {
    mostrar(tarea, sinVerificar)
    await waitFor(() => expect(titulo()).toBe(PR.sinMandar.tarea.titulo))
    expect(screen.getByText(PR.sinMandar.tarea.detalleConNota)).toBeTruthy()
    expect(screen.queryByText(PR.sinCorregir.titulo)).toBeNull()
    expect(screen.queryByText(MI_PROGRESO.esperaATuDocente)).toBeNull()
  })

  it('al guardarse pasa sola a la de siempre, y lo anuncia la región del guardado', async () => {
    mostrar(tarea, sinVerificar)
    await waitFor(() => expect(titulo()).toBe(PR.sinMandar.tarea.titulo))
    await volveLaSenal()
    await waitFor(() => expect(titulo()).toBe(PR.sinCorregir.titulo))
    expect(screen.getByText(MI_PROGRESO.esperaATuDocente)).toBeTruthy()
    expect(screen.getAllByRole('status').filter((r) => r.textContent?.includes(GUARDADO_DEL_RESULTADO.guardado))).toHaveLength(1)
  })

  it('con la nota ya corregida en el equipo: se sigue viendo, y no promete «vas a ver tu nota»', async () => {
    mostrar(tarea, bien)
    await waitFor(() => expect(titulo()).toBe(PR.sinMandar.tarea.titulo))
    expect(screen.getByText(PR.sinMandar.tarea.detalle)).toBeTruthy()
    expect(screen.getByText('/10')).toBeTruthy()
  })

  it('si no entró en el almacén, no dice que quedó guardada', async () => {
    const guardar = Storage.prototype.setItem
    const lleno = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, clave: string, valor: string) {
      if (!clave.includes(viewer.id)) return guardar.call(this, clave, valor)
      throw new Error('QuotaExceededError')
    })
    mostrar(tarea, sinVerificar)
    await waitFor(() => expect(titulo()).toBe(PR.sinMandar.tarea.titulo))
    expect(screen.getByText(PR.sinMandar.soloAbierta)).toBeTruthy()
    lleno.mockRestore()
  })

  it('rechazada: ni «entregada» ni «falta mandar»', async () => {
    haySenal = true
    rechazo = true
    mostrar(tarea, sinVerificar)
    await waitFor(() => expect(titulo()).toBe(PR.noEntregada.titulo))
    expect(screen.queryByText(MI_PROGRESO.esperaATuDocente)).toBeNull()
  })
})

describe('EQD3.1 · la práctica', () => {
  it('dice lo mismo sin hablar de «tarea»', async () => {
    mostrar(practica, bien)
    await waitFor(() => expect(titulo()).toBe(PR.sinMandar.practica.titulo))
    expect(screen.getByText(PR.sinMandar.practica.detalle)).toBeTruthy()
    expect(`${PR.sinMandar.practica.titulo} ${PR.sinMandar.practica.detalle}`).not.toMatch(/tarea|nota/i)
  })
})

describe('EQD3.1 · un diagnóstico', () => {
  const diagnostico = { ...tarea, devolucion: 'al_final' } as QuizConfig

  it('sin señal no dice «Listo, gracias», y nunca muestra nota; al mandarse, sí y lo anuncia', async () => {
    mostrar(diagnostico, bien)
    await waitFor(() => expect(titulo()).toBe(PR.sinMandar.tarea.titulo))
    expect(document.body.textContent).not.toMatch(/\/10|nota/i)
    expect(screen.getByRole('status').textContent).toBe('')
    await volveLaSenal()
    await waitFor(() => expect(titulo()).toBe(DIAGNOSTICO_TERMINADO.titulo))
    expect(screen.getByRole('status').textContent).toBe(DIAGNOSTICO_TERMINADO.entregada)
  })

  it('con señal desde el principio, la de siempre y sin anuncio de más', async () => {
    haySenal = true
    mostrar(diagnostico, bien)
    await act(async () => {})
    expect(titulo()).toBe(DIAGNOSTICO_TERMINADO.titulo)
    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('rechazado: no agradece', async () => {
    haySenal = true
    rechazo = true
    mostrar(diagnostico, bien)
    await waitFor(() => expect(titulo()).toBe(PR.noEntregada.titulo))
    expect(screen.getByText(GUARDADO_DEL_RESULTADO.error('No te quedan intentos'))).toBeTruthy()
  })
})
