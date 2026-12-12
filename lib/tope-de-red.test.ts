import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { conTope, topeDeTiempoParaRuta, TOPE_CORTO_MS, TOPE_LARGO_MS } from './tope-de-red'
import { ERRORES } from './textos'

describe('LS442 · topeDeTiempoParaRuta', () => {
  it('lo común es corto', () => {
    for (const r of ['/api/teacher/alumnos', '/api/classrooms/join', '/api/user/profile', '/api/teacher/quizzes/12', '/api/quiz/save-result']) {
      expect(topeDeTiempoParaRuta(r), r).toBe(TOPE_CORTO_MS)
    }
  })
  it('lo que usa IA o lee archivos es largo (≥ 120 s)', () => {
    for (const r of ['/api/generate-quiz', '/api/explain-error', '/api/curriculum/parse-program', '/api/teacher/programs/extract', '/api/teacher/quizzes/9/regenerate-question', '/api/teacher/diagnosticos/3/cuestionarios', '/api/autodidacta/4/trabajo-practico']) {
      expect(topeDeTiempoParaRuta(r), r).toBe(TOPE_LARGO_MS)
    }
    expect(TOPE_LARGO_MS).toBeGreaterThanOrEqual(120_000)
  })
})

describe('LS442 · conTope', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('pasado el tiempo aborta con el mensaje para la persona', () => {
    const { init } = conTope({ method: 'POST' }, 1000)
    expect(init.method).toBe('POST')
    expect(init.signal!.aborted).toBe(false)
    vi.advanceTimersByTime(1000)
    expect(init.signal!.aborted).toBe(true)
    expect((init.signal!.reason as Error).message).toBe(ERRORES.sinConexion)
  })

  it('si la respuesta llegó a tiempo, el reloj se frena y no aborta', () => {
    const { init, terminoElPedido } = conTope(undefined, 1000)
    terminoElPedido()
    vi.advanceTimersByTime(5000)
    expect(init.signal!.aborted).toBe(false)
  })

  it('la señal de quien pidió también aborta (y con su motivo), incluso con el reloj frenado', () => {
    const suya = new AbortController()
    const { init, terminoElPedido } = conTope({ signal: suya.signal }, 1000)
    terminoElPedido()
    suya.abort(new Error('desmontó'))
    expect(init.signal!.aborted).toBe(true)
    expect((init.signal!.reason as Error).message).toBe('desmontó')
  })

  it('si ya venía abortada, sigue abortada', () => {
    const suya = new AbortController()
    suya.abort()
    expect(conTope({ signal: suya.signal }, 1000).init.signal!.aborted).toBe(true)
  })
})

describe('LS442b · importaciones grandes', () => {
  it('importar al banco y al grupo tienen el tope largo', () => {
    expect(topeDeTiempoParaRuta('/api/teacher/banco/importar')).toBe(TOPE_LARGO_MS)
    expect(topeDeTiempoParaRuta('/api/teacher/grupos/12/importar')).toBe(TOPE_LARGO_MS)
    expect(topeDeTiempoParaRuta('/api/teacher/grupos/12')).toBe(TOPE_CORTO_MS)
  })
})
