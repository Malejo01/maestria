import { beforeEach, describe, expect, it, vi } from 'vitest'

/** C612 · La marca es un UPDATE condicional: la gana un solo pedido. */
const { sqlMock } = vi.hoisted(() => ({ sqlMock: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { marcarPracticaExtraGenerada } from './practica-extra-server'

beforeEach(() => {
  sqlMock.mockReset()
})

describe('marcarPracticaExtraGenerada', () => {
  it('marca solo la de esa persona y solo si nadie la marcó', async () => {
    sqlMock.mockResolvedValue([{ id: 31 }])
    expect(await marcarPracticaExtraGenerada('ana', 31)).toBe(true)
    const texto = (sqlMock.mock.calls[0][0] as TemplateStringsArray).join('?')
    expect(texto).toMatch(/UPDATE practicas_extra SET generada_el = NOW\(\)[\s\S]*generada_el IS NULL[\s\S]*RETURNING id/)
    expect(sqlMock.mock.calls[0].slice(1)).toEqual([31, 'ana'])
  })
  it('ya marcada: false', async () => {
    sqlMock.mockResolvedValue([])
    expect(await marcarPracticaExtraGenerada('ana', 31)).toBe(false)
  })
  it('sin la 091 (42703) se sigue como antes', async () => {
    sqlMock.mockRejectedValue(Object.assign(new Error('no existe'), { code: '42703' }))
    expect(await marcarPracticaExtraGenerada('ana', 31)).toBe(true)
  })
  it('otro error se propaga: sin marca no se gasta', async () => {
    sqlMock.mockRejectedValue(new Error('caída'))
    await expect(marcarPracticaExtraGenerada('ana', 31)).rejects.toThrow('caída')
  })
})
