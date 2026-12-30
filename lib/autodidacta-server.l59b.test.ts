import { describe, expect, it, vi } from 'vitest'

/** L59 (K1) · Los simulacros de hoy se cuentan desde la medianoche argentina. */
const { sqlMock } = vi.hoisted(() => ({ sqlMock: vi.fn(async (..._: unknown[]) => [{ n: 2 }]) }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))

import { simulacrosDeHoy } from './autodidacta-server'

describe('K1 · simulacrosDeHoy', () => {
  it('cuenta los de la cuenta desde las 0 h de Argentina', async () => {
    expect(await simulacrosDeHoy('u1', new Date('2026-12-30T01:30:00Z'))).toBe(2)
    expect(sqlMock.mock.calls[0].slice(1)).toEqual(['u1', '2026-12-29T00:00:00-03:00'])
  })
})
