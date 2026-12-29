import { describe, expect, it, vi } from 'vitest'
import { ejecutar } from './corregir-a-reforzar-classroom'
import type { Sql } from './lib/db-target'

const filas = [
  { id: 1, grupo: 'classroom-2', materia: 'Álgebra', repetida: false },
  { id: 2, grupo: 'classroom-9', materia: null, repetida: false },
  { id: 3, grupo: 'classroom-2', materia: 'Álgebra', repetida: true },
]
const base = () => vi.fn(async (partes: TemplateStringsArray, ..._valores: unknown[]) => (partes.join('?').includes('UPDATE') ? [{ id: 1 }] : filas))
const correr = async (sql: ReturnType<typeof base>, aplicar: boolean) => {
  const log: string[] = []
  const n = await ejecutar({ sql: sql as unknown as Sql, aplicar, log: (m) => log.push(m) })
  return { n, salida: log.join('\n') }
}

describe('corregir «A reforzar» con classroom-N', () => {
  it('en seco no escribe, y no muestra nombres', async () => {
    const sql = base()
    const { n, salida } = await correr(sql, false)
    expect(n).toBe(0)
    expect(sql).toHaveBeenCalledTimes(1)
    expect(salida).toContain('se corrigen: 1')
    expect(salida).not.toContain('Álgebra')
  })
  it('con --aplicar cambia solo las que tienen materia y no se repiten', async () => {
    const sql = base()
    expect((await correr(sql, true)).n).toBe(1)
    expect(sql.mock.calls[1].slice(1)).toEqual([[1], ['classroom-2'], ['Álgebra']])
  })
})
