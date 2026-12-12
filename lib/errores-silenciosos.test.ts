import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS318 · Cosas que se tragan el error a propósito (no tumban la respuesta) pero que pierden un dato:
 * ahora no son mudas. Un error de la base tiene que llegar a Sentry y la función no tiene que lanzar.
 */
const { sqlMock, captureRouteFailure, estado } = vi.hoisted(() => ({ sqlMock: vi.fn(), captureRouteFailure: vi.fn(), estado: { hitoInsertado: true } }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure }))
vi.mock('next/server', () => ({ after: () => { throw new Error('fuera de un pedido') } }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }))

import { feedbacksDelIntento, guardarFeedback, olvidarLa070 } from './respuestas-reveladas-server'
import { marcarHitoDespues, olvidarLa064 } from './hitos-server'

const falla = Object.assign(new Error('se cortó la conexión'), { code: 'ECONNRESET' })

beforeEach(() => {
  vi.clearAllMocks()
  olvidarLa064()
  olvidarLa070()
  estado.hitoInsertado = true
})

describe('guardarFeedback / feedbacksDelIntento', () => {
  it('si el UPDATE falla, no lanza y avisa a Sentry', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      const q = partes.join('?')
      if (q.includes('information_schema.columns')) return [{ ok: 1 }]
      throw falla
    })
    await expect(guardarFeedback('ana', 7, 'q1', 1, 'Bien razonado')).resolves.toBeUndefined()
    expect(captureRouteFailure).toHaveBeenCalledTimes(1)
    expect(captureRouteFailure.mock.calls[0][1]).toMatchObject({ endpoint: 'lib/respuestas-reveladas-server', operation: 'guardar_feedback' })
  })

  it('si la lectura de los feedbacks falla, devuelve vacío y avisa', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      if (partes.join('?').includes('information_schema.columns')) return [{ ok: 1 }]
      throw falla
    })
    const r = await feedbacksDelIntento('ana', 7, 1)
    expect(r.size).toBe(0)
    expect(captureRouteFailure).toHaveBeenCalled()
  })
})

describe('marcarHitoDespues · el evento a Meta', () => {
  it('si el aviso a Meta (alInsertar) falla, no rompe y avisa a Sentry', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      const q = partes.join('?')
      if (q.includes('to_regclass')) return [{ tabla: 'hitos_docente', columna: true }]
      if (q.includes('information_schema')) return [{ columna: true }]
      if (q.includes('FROM users WHERE id')) return [{ email: 'profe@ejemplo.test', role: 'DOCENTE', is_guest: false, ejemplo: false }]
      if (q.includes('INSERT INTO hitos_docente')) return [{ hito: 'registro' }]
      return []
    })
    const alInsertar = vi.fn(async () => {
      throw falla
    })
    marcarHitoDespues('doc1', 'registro', undefined, alInsertar)
    await vi.waitFor(() => expect(captureRouteFailure).toHaveBeenCalled())
    expect(alInsertar).toHaveBeenCalledTimes(1)
    expect(captureRouteFailure.mock.calls[0][1]).toMatchObject({ endpoint: 'lib/hitos-server', operation: 'evento_del_hito' })
  })
})
