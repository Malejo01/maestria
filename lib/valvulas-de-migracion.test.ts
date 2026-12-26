import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS318b · Cada válvula `tieneLaNNN` que traga el error de la base:
 *  - un error pasajero (red, timeout): false para ese pedido, no se recuerda (el siguiente vuelve a preguntar) y se avisa;
 *  - una falta de tabla o columna (42P01, 42703): false y sin aviso (es lo esperado si la migración no corrió).
 */
const { sqlMock, captureRouteFailure } = vi.hoisted(() => ({ sqlMock: vi.fn(), captureRouteFailure: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure }))
vi.mock('next/server', () => ({ after: () => {} }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }))

interface Caso {
  nombre: string
  modulo: () => Promise<Record<string, unknown>>
  funcion: string
  /** Lo que devuelve la base cuando la migración corrió. */
  filasOk: unknown[]
}

const CASOS: Caso[] = [
  { nombre: 'tieneLa061', modulo: () => import('./banco-guardadas-server'), funcion: 'tieneLa061', filasOk: [{ tabla: 'banco_guardadas' }] },
  { nombre: 'tieneLa058', modulo: () => import('./borrador-docente-server'), funcion: 'tieneLa058', filasOk: [{ marca: true }] },
  { nombre: 'tieneLa062', modulo: () => import('./diagnostico-server'), funcion: 'tieneLa062', filasOk: [] },
  { nombre: 'tieneLa054', modulo: () => import('./email/preferencias-server'), funcion: 'tieneLa054', filasOk: [{ preferencias: 'a', enviados: 'b' }] },
  { nombre: 'tieneLa060', modulo: () => import('./en-vivo-server'), funcion: 'tieneLa060', filasOk: [{ tabla: 'progreso_en_vivo' }] },
  { nombre: 'tieneLa064', modulo: () => import('./hitos-server'), funcion: 'tieneLa064', filasOk: [{ tabla: 'hitos_docente', columna: true }] },
  { nombre: 'tieneLa067', modulo: () => import('./hitos-server'), funcion: 'tieneLa067', filasOk: [{ columna: true }] },
  { nombre: 'tieneLa066', modulo: () => import('./instituciones-server'), funcion: 'tieneLa066', filasOk: [{ tabla: 'instituciones' }] },
  { nombre: 'tieneLa068', modulo: () => import('./materia-personal-server'), funcion: 'tieneLa068', filasOk: [{ x: 1 }] },
  { nombre: 'tieneLa063', modulo: () => import('./pistas-en-tareas-server'), funcion: 'tieneLa063', filasOk: [{ tabla: 'pistas_en_tareas' }] },
  { nombre: 'tieneLa057', modulo: () => import('./respuestas-reveladas-server'), funcion: 'tieneLa057', filasOk: [{ tabla: 'respuestas_reveladas' }] },
  { nombre: 'tieneLa070', modulo: () => import('./respuestas-reveladas-server'), funcion: 'tieneLa070', filasOk: [{ ok: 1 }] },
  { nombre: 'ejemploDisponible', modulo: () => import('./materia-de-ejemplo-server'), funcion: 'ejemploDisponible', filasOk: [{ n: 3 }] },
]

const pasajero = Object.assign(new Error('fetch failed'), { code: 'ECONNRESET' })
const AHORA = 1_800_000_000_000
// Cada caso importa su módulo en frío (resetModules): con la máquina cargada el primero pasa de 15 s (EQB7.2b, como EQB5.1).
const TIEMPO = 60_000

beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
})

describe.each(CASOS)('$nombre', (caso) => {
  it('un error pasajero: false para ese pedido, se avisa y el siguiente pedido vuelve a preguntar', async () => {
    const m = await caso.modulo()
    const f = m[caso.funcion] as (ahora?: number) => Promise<boolean>
    sqlMock.mockRejectedValueOnce(pasajero)
    expect(await f(AHORA)).toBe(false)
    expect(captureRouteFailure).toHaveBeenCalledTimes(1)
    expect(captureRouteFailure.mock.calls[0][1]).toMatchObject({ endpoint: 'lib/valvula-de-migracion', operation: caso.nombre })

    // Pasaron los recuerdos cortos (los 10 s de 064, 066 y 067): ahora la base responde y la válvula lo ve.
    sqlMock.mockResolvedValue(caso.filasOk)
    const llamadas = sqlMock.mock.calls.length
    const segundo = await f(AHORA + 30_000)
    expect(sqlMock.mock.calls.length).toBeGreaterThan(llamadas)
    if (caso.nombre !== 'tieneLa062') expect(segundo).toBe(true)
  }, TIEMPO)

  it('falta la tabla o la columna (42P01 / 42703): false y sin aviso', async () => {
    const m = await caso.modulo()
    const f = m[caso.funcion] as (ahora?: number) => Promise<boolean>
    sqlMock.mockRejectedValueOnce(Object.assign(new Error('does not exist'), { code: '42703' }))
    expect(await f(AHORA)).toBe(false)
    expect(captureRouteFailure).not.toHaveBeenCalled()
  }, TIEMPO)
})

describe('laBaseAceptaElTipo', () => {
  it('un error pasajero: false y avisa; el siguiente pedido vuelve a preguntar', async () => {
    const { laBaseAceptaElTipo } = await import('./tipos-moodle-server')
    sqlMock.mockRejectedValueOnce(pasajero)
    expect(await laBaseAceptaElTipo('matching')).toBe(false)
    expect(captureRouteFailure).toHaveBeenCalledTimes(1)
    sqlMock.mockResolvedValue([{ def: "CHECK (question_type IN ('matching'))" }])
    expect(await laBaseAceptaElTipo('matching')).toBe(true)
  })
})
