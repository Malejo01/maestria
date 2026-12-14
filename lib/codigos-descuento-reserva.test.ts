import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * BI4 · La reserva del uso: una sola transacción, con el candado de la fila del
 * código ANTES del insert condicionado al tope. Un simulador de dos canjes a la
 * vez comprueba que, con el candado, el tope de 1 no se pasa.
 */
const { sqlMock, transaction } = vi.hoisted(() => ({ sqlMock: vi.fn(), transaction: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: Object.assign(sqlMock, { transaction }) }))

import { reservarUso } from './codigos-descuento-server'

beforeEach(() => {
  vi.clearAllMocks()
  sqlMock.mockImplementation((partes: TemplateStringsArray) => partes.join('?'))
})

describe('reservarUso', () => {
  it('pide el candado (FOR UPDATE) y después el insert condicionado al tope, en una transacción', async () => {
    transaction.mockResolvedValue([[{ id: 9 }], [{ user_id: 'agus' }], [{}]])
    expect(await reservarUso(9, 'agus')).toBe('nuevo')
    expect(transaction).toHaveBeenCalledTimes(1)
    const [lock, insert] = transaction.mock.calls[0][0] as string[]
    expect(lock).toMatch(/FOR UPDATE/)
    expect(insert).toMatch(/INSERT INTO codigos_descuento_usos/)
    expect(insert).toMatch(/< c\.usos_maximos/)
  })

  it('los tres resultados: nuevo, ya_estaba y agotado', async () => {
    transaction.mockResolvedValueOnce([[{ id: 9 }], [], [{ '?column?': 1 }]])
    expect(await reservarUso(9, 'agus')).toBe('ya_estaba')
    transaction.mockResolvedValueOnce([[{ id: 9 }], [], []])
    expect(await reservarUso(9, 'otra')).toBe('agotado')
  })

  it('dos canjes simultáneos con tope 1: uno entra y el otro queda agotado', async () => {
    // El simulador serializa las transacciones por el candado de la fila, como Postgres:
    // la segunda espera a que la primera termine y recién ahí ve su uso.
    sqlMock.mockImplementation((partes: TemplateStringsArray, ...v: unknown[]) => ({ q: partes.join('?'), v }))
    const usos = new Set<string>()
    let cola: Promise<unknown> = Promise.resolve()
    transaction.mockImplementation((consultas: { q: string; v: unknown[] }[]) => {
      const quien = String(consultas[1].v.find((x) => typeof x === 'string'))
      const turno = cola.then(async () => {
        await new Promise((r) => setTimeout(r, 5))
        const nuevo = usos.size < 1 && !usos.has(quien)
        if (nuevo) usos.add(quien)
        return [[{ id: 9 }], nuevo ? [{ user_id: quien }] : [], usos.has(quien) ? [{}] : []]
      })
      cola = turno
      return turno
    })
    const [a, b] = await Promise.all([reservarUso(9, 'persona-a'), reservarUso(9, 'persona-b')])
    expect([a, b].sort()).toEqual(['agotado', 'nuevo'])
    expect(usos.size).toBe(1)
  })
})
