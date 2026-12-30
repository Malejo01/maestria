import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L62 (K1) · El tope de simulacros se chequea y se anota en una sola transacción: dos pedidos en paralelo no lo pasan. */
const h = vi.hoisted(() => {
  type Consulta = { texto: string; valores: unknown[] }
  const filas: { id: number; userId: unknown }[] = []
  const transacciones: Consulta[][] = []
  const borrados: unknown[] = []
  let cola: Promise<unknown> = Promise.resolve()
  const correr = async (q: Consulta) => {
    await Promise.resolve()
    if (q.texto.includes('pg_advisory_xact_lock')) return []
    if (q.texto.includes('INSERT INTO autodidacta_usos')) {
      const [userId] = q.valores
      const hay = filas.filter((f) => f.userId === userId).length
      await Promise.resolve()
      if (hay >= Number(q.valores.at(-1))) return []
      filas.push({ id: filas.length + 1, userId })
      return [{ id: filas.length }]
    }
    if (q.texto.includes('DELETE FROM autodidacta_usos')) borrados.push(q.valores[0])
    return []
  }
  const sql = Object.assign(
    (partes: TemplateStringsArray, ...valores: unknown[]) => {
      const q = { texto: partes.join('?'), valores }
      return Object.assign(q, { then: (ok: (v: unknown) => unknown, mal?: (e: unknown) => unknown) => correr(q).then(ok, mal) })
    },
    {
      // El candado del doble: con él, las transacciones van de a una; sin él, se mezclan como en la base.
      transaction: (consultas: Consulta[]) => {
        transacciones.push(consultas)
        const ejecutar = async () => {
          const r: unknown[] = []
          for (const q of consultas) r.push(await correr(q))
          return r
        }
        if (!consultas[0].texto.includes('pg_advisory_xact_lock')) return ejecutar()
        const turno = cola.then(ejecutar)
        cola = turno.catch(() => {})
        return turno
      },
    },
  )
  return { sql, filas, transacciones, borrados }
})
vi.mock('@/lib/db', () => ({ sql: h.sql }))

import { liberarSimulacro, reservarSimulacro } from './autodidacta-server'

const transaccion = h.sql.transaction
beforeEach(() => {
  h.sql.transaction = transaccion
  h.filas.length = 0
  h.transacciones.length = 0
  h.borrados.length = 0
})

describe('K1 · reservarSimulacro', () => {
  it('con 1 hoy, de dos pedidos en paralelo entra uno solo', async () => {
    h.filas.push({ id: 1, userId: 'u1' })
    const r = await Promise.all([reservarSimulacro('u1', 57, 2), reservarSimulacro('u1', 57, 2)])
    expect(r.filter((x) => x === 'tope')).toHaveLength(1)
    expect(h.filas).toHaveLength(2)
  })
  it('cuenta desde las 0 h de Argentina y anota con el candado primero', async () => {
    expect(await reservarSimulacro('u1', 57, 2, new Date('2026-12-30T01:30:00Z'))).toBe(1)
    const [candado, alta] = h.transacciones[0]
    expect(candado.texto).toContain('pg_advisory_xact_lock')
    expect(alta.valores).toEqual(['u1', 57, 'u1', '2026-12-29T00:00:00-03:00', 2])
  })
  it('sin la 041 (no hay tabla) no lanza ni pone tope', async () => {
    h.sql.transaction = vi.fn().mockRejectedValueOnce(Object.assign(new Error('relation does not exist'), { code: '42P01' })) as never
    await expect(reservarSimulacro('u1', 57, 2)).resolves.toBeUndefined()
  })
  it('otro error de la base sí sale', async () => {
    h.sql.transaction = vi.fn().mockRejectedValueOnce(new Error('sin conexión')) as never
    await expect(reservarSimulacro('u1', 57, 2)).rejects.toThrow('sin conexión')
  })
  it('liberar borra esa fila y no otra', async () => {
    await liberarSimulacro(7)
    expect(h.borrados).toEqual([7])
  })
})
