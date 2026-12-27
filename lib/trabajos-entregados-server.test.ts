import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, captura } = vi.hoisted(() => ({ sqlMock: vi.fn(), captura: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: captura }))

import { liberarEntrega, marcarCorregida, reservarEntrega, RETOMAR_TRAS_MINUTOS } from './trabajos-entregados-server'

const texto = (i: number) => (sqlMock.mock.calls[i][0] as TemplateStringsArray).join('?').replace(/\s+/g, ' ')

beforeEach(() => {
  sqlMock.mockReset()
  captura.mockReset()
})

describe('CQ3 · reservarEntrega', () => {
  it('una sola sentencia atómica (INSERT ON CONFLICT DO UPDATE ... WHERE retomable RETURNING), sin leer antes', async () => {
    sqlMock.mockResolvedValueOnce([{ '?column?': 1 }])
    expect(await reservarEntrega('u1', 7, 123)).toBe('reservada')
    expect(sqlMock).toHaveBeenCalledTimes(1)
    expect(texto(0)).toContain('INSERT INTO trabajos_entregados')
    expect(texto(0)).toContain('ON CONFLICT (user_id, program_id, emitido_en) DO UPDATE SET entregado_el = NOW()')
    expect(texto(0)).toContain('corregido_el IS NULL')
    expect(texto(0)).toContain('entregado_el < NOW() - make_interval(mins => ')
    expect(texto(0)).toContain('RETURNING')
    expect(sqlMock.mock.calls[0].slice(1)).toEqual(['u1', 7, 123, RETOMAR_TRAS_MINUTOS])
  })
  it('fila ya corregida: ya_entregado', async () => {
    sqlMock.mockResolvedValueOnce([]).mockResolvedValueOnce([{ corregido_el: new Date() }])
    expect(await reservarEntrega('u1', 7, 123)).toBe('ya_entregado')
  })
  it('fila reservada hace poco y sin corregir: corrigiendo', async () => {
    sqlMock.mockResolvedValueOnce([]).mockResolvedValueOnce([{ corregido_el: null }])
    expect(await reservarEntrega('u1', 7, 123)).toBe('corrigiendo')
  })
  it('una fila reservada hace más de 3 minutos sin corregir se retoma (la sentencia devuelve la fila)', async () => {
    sqlMock.mockResolvedValueOnce([{ '?column?': 1 }])
    expect(await reservarEntrega('u1', 7, 123)).toBe('reservada')
    expect(sqlMock).toHaveBeenCalledTimes(1)
  })
  it('sin la 078 (42P01), sin_tabla', async () => {
    sqlMock.mockRejectedValueOnce(Object.assign(new Error('no existe'), { code: '42P01' }))
    expect(await reservarEntrega('u1', 7, 123)).toBe('sin_tabla')
  })
  it('sin la columna corregido_el (42703) degrada a la reserva simple de antes', async () => {
    sqlMock.mockRejectedValueOnce(Object.assign(new Error('columna'), { code: '42703' })).mockResolvedValueOnce([{ '?column?': 1 }])
    expect(await reservarEntrega('u1', 7, 123)).toBe('reservada')
    expect(texto(1)).toContain('ON CONFLICT DO NOTHING')
    sqlMock.mockRejectedValueOnce(Object.assign(new Error('columna'), { code: '42703' })).mockResolvedValueOnce([])
    expect(await reservarEntrega('u1', 7, 123)).toBe('ya_entregado')
  })
  it('otro error de la base se propaga (la ruta da 500 sin gastar IA)', async () => {
    sqlMock.mockRejectedValueOnce(Object.assign(new Error('red'), { code: '08006' }))
    await expect(reservarEntrega('u1', 7, 123)).rejects.toThrow('red')
  })
})

describe('CQ3 · marcarCorregida', () => {
  it('marca corregido_el de esa fila', async () => {
    sqlMock.mockResolvedValueOnce([])
    await marcarCorregida('u1', 7, 123)
    expect(texto(0)).toContain('UPDATE trabajos_entregados SET corregido_el = NOW()')
    expect(sqlMock.mock.calls[0].slice(1)).toEqual(['u1', 7, 123])
  })
  it('nunca lanza: sin tabla o columna calla, otro error se avisa', async () => {
    sqlMock.mockRejectedValueOnce(Object.assign(new Error('x'), { code: '42703' }))
    await expect(marcarCorregida('u1', 7, 123)).resolves.toBeUndefined()
    expect(captura).not.toHaveBeenCalled()
    sqlMock.mockRejectedValueOnce(new Error('red'))
    await expect(marcarCorregida('u1', 7, 123)).resolves.toBeUndefined()
    expect(captura).toHaveBeenCalledTimes(1)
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
