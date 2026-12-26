import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L10-1 · Liberar la reserva de una práctica que no se pudo armar. */
const { sqlMock } = vi.hoisted(() => ({ sqlMock: vi.fn() }))

vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { liberarPracticaExtra } from './practica-extra-server'

beforeEach(() => {
  vi.clearAllMocks()
  sqlMock.mockResolvedValue([])
})

describe('L10-1 · liberarPracticaExtra', () => {
  it('borra en una sola sentencia, solo la de este usuario y solo si no se usó', async () => {
    await liberarPracticaExtra('ana', 31)
    expect(sqlMock).toHaveBeenCalledTimes(1)
    const [partes, ...valores] = sqlMock.mock.calls[0] as [string[], ...unknown[]]
    expect(partes.join('?').replace(/\s+/g, ' ').trim()).toBe(
      'DELETE FROM practicas_extra pe WHERE pe.id = ? AND pe.user_id = ? AND NOT EXISTS (SELECT 1 FROM quiz_attempts t WHERE t.practica_extra_id = pe.id)',
    )
    expect(valores).toEqual([31, 'ana'])
  })
})
