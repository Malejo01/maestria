import { describe, expect, it, vi } from 'vitest'

/** L56 (C677): al crear una invitación se sabe cuál es. Solo el id: el token no cambia de lugar. */
const { sqlMock } = vi.hoisted(() => ({ sqlMock: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/valvulas-institucion', async (original) => ({ ...(await original<typeof import('./valvulas-institucion')>()), tieneLa066: async () => true }))
vi.mock('@/lib/instituciones', async (original) => ({ ...(await original<typeof import('./instituciones')>()), institucionesActivas: () => true }))

import { crearInvitacionDelAdmin } from './instituciones-admin-server'

describe('crearInvitacionDelAdmin', () => {
  it('devuelve el id de la invitación creada', async () => {
    sqlMock.mockResolvedValue([{ existe: 1, creada: 1, id: 41 }])
    expect(await crearInvitacionDelAdmin(3, 'admin')).toMatchObject({ ok: true, id: 41 })
    expect(sqlMock.mock.calls[0][0].join('?')).toContain('(SELECT id FROM nueva) AS id')
  })
})
