import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS334 · Los topes por plan, en observación: sin la variable no consulta NADA; con ella, una consulta de 28 días y el cálculo en memoria. */
const m = vi.hoisted(() => ({ query: vi.fn(), filas: [] as Record<string, unknown>[] }))
vi.mock('@/lib/db', () => ({ sql: { query: m.query } }))

import { leerTopesObservados } from './topes-por-plan-server'
import { CONSULTA_DE_CONSUMO } from './topes-por-plan'

beforeEach(() => {
  vi.clearAllMocks()
  m.query.mockImplementation(async () => m.filas)
  m.filas = []
})

describe('leerTopesObservados', () => {
  it('sin la variable MAESTRIA_TOPES_POR_PLAN devuelve null y no toca la base', async () => {
    expect(await leerTopesObservados(new Date(), {})).toBeNull()
    expect(await leerTopesObservados(new Date(), { MAESTRIA_TOPES_POR_PLAN: '0' })).toBeNull()
    expect(await leerTopesObservados(new Date(), { MAESTRIA_TOPES_POR_PLAN: 'si' })).toBeNull()
    expect(m.query).not.toHaveBeenCalled()
  })

  it('con «observar» o «1» hace UNA consulta de 28 días y devuelve las ventanas de 7 y de 28', async () => {
    for (const v of ['observar', '1', ' OBSERVAR ']) {
      m.query.mockClear()
      const r = await leerTopesObservados(new Date('2026-12-10T12:00:00Z'), { MAESTRIA_TOPES_POR_PLAN: v })
      expect(m.query).toHaveBeenCalledTimes(1)
      expect(m.query).toHaveBeenCalledWith(CONSULTA_DE_CONSUMO, [28])
      expect(r).not.toBeNull()
      expect(Array.isArray(r?.dias7)).toBe(true)
      expect(Array.isArray(r?.dias28)).toBe(true)
    }
  })

  it('sin consumo registrado, las dos ventanas dan lo mismo: sin docentes que contar', async () => {
    const r = await leerTopesObservados(new Date('2026-12-10T12:00:00Z'), { MAESTRIA_TOPES_POR_PLAN: '1' })
    expect(r?.dias7).toEqual(r?.dias28)
    expect(JSON.stringify(r?.dias7)).not.toMatch(/"docentes":[1-9]/)
  })

  it('un error de la base se propaga: quien llama decide (es una lectura a demanda)', async () => {
    m.query.mockRejectedValue(new Error('base caída'))
    await expect(leerTopesObservados(new Date(), { MAESTRIA_TOPES_POR_PLAN: '1' })).rejects.toThrow('base caída')
  })
})
