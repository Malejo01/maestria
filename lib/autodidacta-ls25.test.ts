import { describe, expect, it, vi } from 'vitest'

/** LS25 · La consulta barata del vacío de /aulas. Datos ficticios. */
const db = vi.hoisted(() => ({ respuesta: async (): Promise<unknown> => [], llamadas: 0 }))
vi.mock('@/lib/db', () => ({
  sql: () => {
    db.llamadas++
    return db.respuesta()
  },
}))

import { tieneMateriasPersonales } from '@/lib/autodidacta-server'

describe('tieneMateriasPersonales', () => {
  it('true si el EXISTS da true, con una sola consulta', async () => {
    db.llamadas = 0
    db.respuesta = async () => [{ tiene: true }]
    expect(await tieneMateriasPersonales('u1')).toBe(true)
    expect(db.llamadas).toBe(1)
  })
  it('false si no hay materias', async () => {
    db.respuesta = async () => [{ tiene: false }]
    expect(await tieneMateriasPersonales('u1')).toBe(false)
  })
  it('false si falta la migración', async () => {
    db.respuesta = async () => {
      throw { code: '42703' }
    }
    expect(await tieneMateriasPersonales('u1')).toBe(false)
  })
  it('otros errores se propagan', async () => {
    db.respuesta = async () => {
      throw new Error('boom')
    }
    await expect(tieneMateriasPersonales('u1')).rejects.toThrow('boom')
  })
})
