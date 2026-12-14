import { beforeEach, describe, expect, it, vi } from 'vitest'

const sqlMock = vi.fn()
vi.mock('@/lib/db', () => ({ sql: (...args: unknown[]) => sqlMock(...args) }))

import { esDocenteEnLaBase } from './es-docente-server'

describe('esDocenteEnLaBase (LS335)', () => {
  beforeEach(() => sqlMock.mockReset())

  it('un DOCENTE en la base es docente', async () => {
    sqlMock.mockResolvedValue([{ role: 'DOCENTE' }])
    expect(await esDocenteEnLaBase('u1')).toBe(true)
  })
  it('un ALUMNO, un usuario que no existe o un rol raro no lo son', async () => {
    sqlMock.mockResolvedValue([{ role: 'ALUMNO' }])
    expect(await esDocenteEnLaBase('u1')).toBe(false)
    sqlMock.mockResolvedValue([])
    expect(await esDocenteEnLaBase('u1')).toBe(false)
    sqlMock.mockResolvedValue([{ role: 'docente' }])
    expect(await esDocenteEnLaBase('u1')).toBe(false)
  })
})
