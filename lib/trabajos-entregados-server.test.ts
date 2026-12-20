import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, captura } = vi.hoisted(() => ({ sqlMock: vi.fn(), captura: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: captura }))

import { liberarEntrega, reservarEntrega } from './trabajos-entregados-server'

const texto = (i: number) => (sqlMock.mock.calls[i][0] as TemplateStringsArray).join('?').replace(/\s+/g, ' ')

beforeEach(() => {
  sqlMock.mockReset()
  captura.mockReset()
})

describe('CQ3 · reservarEntrega', () => {
  it('una sola sentencia atómica (INSERT ON CONFLICT DO NOTHING RETURNING), sin leer antes', async () => {
    sqlMock.mockResolvedValueOnce([{ '?column?': 1 }])
    expect(await reservarEntrega('u1', 7, 123)).toBe('reservada')
    expect(sqlMock).toHaveBeenCalledTimes(1)
    expect(texto(0)).toContain('INSERT INTO trabajos_entregados')
    expect(texto(0)).toContain('ON CONFLICT DO NOTHING')
    expect(texto(0)).toContain('RETURNING')
    expect(sqlMock.mock.calls[0].slice(1)).toEqual(['u1', 7, 123])
  })
  it('si la fila ya estaba, ya_entregado', async () => {
    sqlMock.mockResolvedValueOnce([])
    expect(await reservarEntrega('u1', 7, 123)).toBe('ya_entregado')
  })
  it('sin la 078 (42P01), sin_tabla', async () => {
    sqlMock.mockRejectedValueOnce(Object.assign(new Error('no existe'), { code: '42P01' }))
    expect(await reservarEntrega('u1', 7, 123)).toBe('sin_tabla')
  })
  it('otro error de la base se propaga (la ruta da 500 sin gastar IA)', async () => {
    sqlMock.mockRejectedValueOnce(Object.assign(new Error('red'), { code: '08006' }))
    await expect(reservarEntrega('u1', 7, 123)).rejects.toThrow('red')
  })
})

describe('CQ3 · liberarEntrega', () => {
  it('borra solo esa fila (persona, materia y hora de la firma)', async () => {
    sqlMock.mockResolvedValueOnce([])
    await liberarEntrega('u1', 7, 123)
    expect(texto(0)).toContain('DELETE FROM trabajos_entregados')
    expect(texto(0)).toContain('user_id =')
    expect(texto(0)).toContain('program_id =')
    expect(texto(0)).toContain('emitido_en =')
    expect(sqlMock.mock.calls[0].slice(1)).toEqual(['u1', 7, 123])
  })
  it('nunca lanza: sin tabla calla y otro error se avisa', async () => {
    sqlMock.mockRejectedValueOnce(Object.assign(new Error('x'), { code: '42P01' }))
    await expect(liberarEntrega('u1', 7, 123)).resolves.toBeUndefined()
    expect(captura).not.toHaveBeenCalled()
    sqlMock.mockRejectedValueOnce(new Error('red'))
    await expect(liberarEntrega('u1', 7, 123)).resolves.toBeUndefined()
    expect(captura).toHaveBeenCalledTimes(1)
  })
})
