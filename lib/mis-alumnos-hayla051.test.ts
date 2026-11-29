import { beforeEach, describe, expect, it, vi } from 'vitest'

// Un doble de la base que contesta «sin filas» a todo: lo que se mira es hayLa051.
const { sqlMock, tieneLa051 } = vi.hoisted(() => ({
  sqlMock: vi.fn(async () => [] as unknown[]),
  tieneLa051: vi.fn(),
}))

vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/preparacion-server', () => ({ tieneLa051, preparacionDeFila: () => null }))
vi.mock('@/lib/fichas-server', () => ({
  leerResumenDeFichas: async () => new Map(),
  faltaLa027: () => false,
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { captureRouteFailure } from '@/lib/observability'
import { leerMisAlumnos } from './alumnos-docente-server'

beforeEach(() => {
  vi.clearAllMocks()
})

describe('leerMisAlumnos · hayLa051 (AE2)', () => {
  it('con la 051: hayLa051 true', async () => {
    tieneLa051.mockResolvedValue(true)
    expect((await leerMisAlumnos('docente')).hayLa051).toBe(true)
  })

  it('sin la 051: hayLa051 false', async () => {
    tieneLa051.mockResolvedValue(false)
    expect((await leerMisAlumnos('docente')).hayLa051).toBe(false)
  })

  it('si la detección de la 051 tira un error, el listado igual se arma con hayLa051 false', async () => {
    tieneLa051.mockRejectedValue(new Error('conexión caída'))
    const lista = await leerMisAlumnos('docente')
    expect(lista.hayLa051).toBe(false)
    expect(lista.alumnos).toEqual([])
    expect(captureRouteFailure).toHaveBeenCalledWith(expect.any(Error), expect.objectContaining({ operation: 'leerHayLa051' }))
  })
})
