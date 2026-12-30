// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'

/** EQD3.1 · Sin señal, la pantalla de resultados no dice «entregada»: lo que terminaste todavía no se mandó. */
const confeti = vi.hoisted(() => Object.assign(vi.fn(), { create: (): unknown => confeti }))
const viewer = vi.hoisted(() => ({ id: 'u1' as string | null }))
const sesion = vi.hoisted(() => ({ status: 'authenticated' }))
vi.mock('canvas-confetti', () => ({ default: confeti }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => viewer.id }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: sesion.status }) }))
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
let vencida = false
/** El pedido sale y no vuelve (hasta que lo corten). */
let colgado = false
const pedir = vi.fn(async (url: unknown) => {
  if (colgado) return new Promise<Response>(() => {})
  if (!haySenal) throw new TypeError('Failed to fetch')
  if (vencida) return new Response(JSON.stringify({ error: 'sesion_vencida' }), { status: 401 })
  if (rechazo) return new Response(JSON.stringify({ error: 'No te quedan intentos' }), { status: 400 })
  return new Response(JSON.stringify(String(url).includes('quiz') ? { id: 1 } : {}), { status: 200 })
})

let corrida = 0
function mostrar(config: QuizConfig, respuesta: Answer) {
  corrida += 1
  act(() => {
    useAppStore.setState({ currentQuiz: { config: config.assignmentId ? { ...config, duenio: viewer.id! } : config, questions: [pregunta], currentIndex: 0, answers: [respuesta], startedAt: `2026-12-27T15:00:${String(corrida).padStart(2, '0')}.000Z` } })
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
  vencida = false
  colgado = false
  sesion.status = 'authenticated'
  pedir.mockClear()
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
  it('sin nada corregido: «Falta mandar tu tarea», sin «entregada» ni «Falta que la corrija tu docente»', async () => {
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
      if (!clave.includes(viewer.id!)) return guardar.call(this, clave, valor)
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
    expect(screen.getByRole('status').textContent).toBe(PR.sinMandar.tarea.titulo)
    await volveLaSenal()
    await waitFor(() => expect(titulo()).toBe(DIAGNOSTICO_TERMINADO.titulo))
    expect(screen.getByRole('status').textContent).toBe(DIAGNOSTICO_TERMINADO.entregada)
  })

  it('con señal desde el principio, pasa de «Mandando» a la de siempre y lo anuncia', async () => {
    haySenal = true
    mostrar(diagnostico, bien)
    await waitFor(() => expect(titulo()).toBe(DIAGNOSTICO_TERMINADO.titulo))
    expect(screen.getByRole('status').textContent).toBe(DIAGNOSTICO_TERMINADO.entregada)
  })

  it('rechazado: no agradece', async () => {
    haySenal = true
    rechazo = true
    mostrar(diagnostico, bien)
    await waitFor(() => expect(titulo()).toBe(PR.noEntregada.titulo))
    expect(screen.getByText(GUARDADO_DEL_RESULTADO.error('No te quedan intentos'))).toBeTruthy()
  })
})

const volver = () => act(async () => void window.dispatchEvent(new Event('online')))
const desarrollo = { ...sinVerificar, type: 'essay' } as unknown as Answer
const anuncios = () => screen.getAllByRole('status').map((r) => r.textContent)

describe('EQD3.1 (revisión) · la sesión venció', () => {
  beforeEach(() => {
    haySenal = true
    vencida = true
  })

  it.each([
    ['tarea', tarea, 'tarea'],
    ['práctica', practica, 'practica'],
  ] as const)('en una %s pide volver a entrar, no internet', async (_, config, cual) => {
    mostrar(config, bien)
    await waitFor(() => expect(screen.getByText(PR.sinMandar[cual].detalleSinSesion)).toBeTruthy())
    expect(titulo()).toBe(PR.sinMandar[cual].titulo)
    expect(document.body.textContent).not.toMatch(/internet/i)
  })

  // EQD4.3: se conserva, y sale solo si vuelve a ser la misma persona (su link personal); con el nombre sería otra.
  it('a un invitado le dice que se manda solo con su link personal, o que avise a su docente', async () => {
    viewer.id = `guest_${corrida + 1}`
    sesion.status = 'unauthenticated'
    mostrar(tarea, sinVerificar)
    await waitFor(() => expect(titulo()).toBe(PR.sinMandar.invitado.titulo(true)))
    expect(screen.getByText(PR.sinMandar.invitado.detalle(true))).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/internet|volvé a entrar/i)
  })

  it('si la tarea tiene fecha, la promesa de mandarla dice hasta cuándo', async () => {
    mostrar({ ...tarea, dueAt: new Date(Date.now() + 7 * 86_400_000).toISOString() } as QuizConfig, bien)
    await waitFor(() => expect(screen.getByText(PR.sinMandar.tarea.detalleSinSesionConCierre)).toBeTruthy())
    expect(screen.getByText(GUARDADO_DEL_RESULTADO.sesionVencidaConCierre)).toBeTruthy()
  })

  it('un diagnóstico también lo dice, y el reintento no anuncia «entregada»', async () => {
    mostrar({ ...tarea, devolucion: 'al_final' } as QuizConfig, bien)
    await waitFor(() => expect(titulo()).toBe(PR.sinMandar.tarea.titulo))
    expect(screen.getByText(PR.sinMandar.tarea.detalleSinSesion)).toBeTruthy()
    colgado = true
    await volver()
    expect(titulo()).toBe(PR.sinMandar.tarea.titulo)
    expect(anuncios()).not.toContain(DIAGNOSTICO_TERMINADO.entregada)
  })

  it('en una tarea, el reintento no vuelve a «Tarea entregada»', async () => {
    mostrar(tarea, sinVerificar)
    await waitFor(() => expect(titulo()).toBe(PR.sinMandar.tarea.titulo))
    colgado = true
    await volver()
    expect(titulo()).toBe(PR.sinMandar.tarea.titulo)
  })
})

describe('EQD3.1 (revisión) · lo demás', () => {
  it('con desarrollo pendiente no promete «vas a ver tu nota»', async () => {
    mostrar(tarea, desarrollo)
    await waitFor(() => expect(screen.getByText(PR.sinMandar.tarea.detalle)).toBeTruthy())
    expect(document.body.textContent).not.toContain('vas a ver tu nota')
  })

  it('la región que dice la nota que llega está montada antes, vacía', async () => {
    mostrar(tarea, sinVerificar)
    await waitFor(() => expect(titulo()).toBe(PR.sinMandar.tarea.titulo))
    const region = document.querySelector('[data-resultado-actualizado]')
    expect(region?.textContent).toBe('')
    pedir.mockImplementationOnce(async () => new Response(JSON.stringify({ quizAttemptId: 1, correccion: { preguntas: { q1: 'bien' }, nota: 10, correctas: 1, total: 1, sinCalificar: 0 } }), { status: 200 }))
    await volveLaSenal()
    await waitFor(() => expect(region?.textContent).not.toBe(''))
    expect(document.querySelector('[data-resultado-actualizado]')).toBe(region)
  })

  it('el diagnóstico anuncia una vez «Falta mandar»', async () => {
    mostrar({ ...tarea, devolucion: 'al_final' } as QuizConfig, bien)
    await waitFor(() => expect(anuncios()).toEqual([PR.sinMandar.tarea.titulo]))
  })

  it('y el rechazo, con su motivo, en una sola región', async () => {
    haySenal = true
    rechazo = true
    mostrar({ ...tarea, devolucion: 'al_final' } as QuizConfig, bien)
    await waitFor(() => expect(anuncios()).toEqual([`${PR.noEntregada.titulo}. ${GUARDADO_DEL_RESULTADO.error('No te quedan intentos')}`]))
  })

  it.each([
    ['una tarea', tarea],
    ['un diagnóstico', { ...tarea, devolucion: 'al_final' } as QuizConfig],
  ])('mientras viaja el primer envío, %s no dice que se entregó', async (_, config) => {
    colgado = true
    mostrar(config, sinVerificar)
    await waitFor(() => expect(titulo()).toBe(PR.mandando.titulo))
    expect(document.body.textContent).not.toMatch(/entregada|Listo, gracias|que la corrija/i)
  })

  it('en el servidor: con 500 no habla de internet', () => {
    expect(JSON.stringify(PR.sinMandar)).not.toContain('Cuando vuelva internet')
  })
})

/** Se cayó la sesión de next-auth al volver a la pestaña, sin red: la práctica la empezó alguien con cuenta. */
describe('EQD3.1 (revisión) · práctica sin grupo con la sesión perdida', () => {
  beforeEach(() => {
    sesion.status = 'unauthenticated'
  })

  it('se encola a nombre de quien la empezó, y la pantalla dice que falta mandarla', async () => {
    mostrar(practica, bien)
    await waitFor(() => expect(titulo()).toBe(PR.sinMandar.practica.titulo))
    expect(Object.keys(localStorage).some((k) => k.includes(`:${viewer.id}:`))).toBe(true)
  })

  it.each([null, 'guest_abc'])('lo de un visitante sin cuenta (%s) no se encola', async (id) => {
    viewer.id = id
    mostrar(practica, bien)
    await act(async () => {})
    expect(pedir).not.toHaveBeenCalled()
  })
})
