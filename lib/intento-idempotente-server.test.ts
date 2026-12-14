import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS334 · Reintentar el guardado de un resultado no crea dos intentos (M1). */
const m = vi.hoisted(() => ({ filas: [] as Record<string, unknown>[], error: null as unknown, valores: [] as unknown[][] }))
vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (_partes: TemplateStringsArray, ...valores: unknown[]) => {
    m.valores.push(valores)
    if (m.error) throw m.error
    return m.filas
  }),
}))

import { buscarIntentoPrevio, esDuplicado, faltaLaColumna, limpiarClientAttemptId } from './intento-idempotente-server'

beforeEach(() => {
  m.filas = []
  m.error = null
  m.valores = []
})

describe('limpiarClientAttemptId', () => {
  it('acepta un uuid o algo parecido (8 a 64 letras, números y guiones) y recorta espacios', () => {
    expect(limpiarClientAttemptId('3f2b8c1e-aaaa-4bbb-8ccc-0123456789ab')).toBe('3f2b8c1e-aaaa-4bbb-8ccc-0123456789ab')
    expect(limpiarClientAttemptId('  abcdefgh  ')).toBe('abcdefgh')
  })
  it('rechaza lo que no es texto, lo corto, lo largo y los caracteres raros', () => {
    for (const malo of [undefined, null, 12345678, {}, 'abc', 'a'.repeat(65), 'con espacio ok1', "a'; DROP", 'ñandú-1234', '']) {
      expect(limpiarClientAttemptId(malo), String(malo)).toBeNull()
    }
    expect(limpiarClientAttemptId('a'.repeat(64))).toBe('a'.repeat(64))
    expect(limpiarClientAttemptId('a'.repeat(8))).toBe('a'.repeat(8))
  })
})

describe('códigos de Postgres', () => {
  it('columna o tabla inexistente (42703, 42P01) y duplicado (23505)', () => {
    expect(faltaLaColumna({ code: '42703' })).toBe(true)
    expect(faltaLaColumna({ code: '42P01' })).toBe(true)
    expect(faltaLaColumna({ code: '23505' })).toBe(false)
    expect(faltaLaColumna(null)).toBe(false)
    expect(esDuplicado({ code: '23505' })).toBe(true)
    expect(esDuplicado({ code: '42703' })).toBe(false)
    expect(esDuplicado(undefined)).toBe(false)
  })
})

describe('buscarIntentoPrevio', () => {
  it('lo busca por id del cliente Y por alumno (otro alumno con el mismo id no encuentra nada ajeno)', async () => {
    await buscarIntentoPrevio('alumno-1', 'id-del-cliente-1')
    expect(m.valores[0]).toEqual(['id-del-cliente-1', 'alumno-1'])
  })

  it('sin fila: nuevo', async () => {
    expect(await buscarIntentoPrevio('a', 'idcliente1')).toEqual({ tipo: 'nuevo' })
  })

  it('con fila: existe, con los números ya convertidos y los null conservados', async () => {
    m.filas = [{ id: '41', classroom_id: '3', assignment_id: null, attempt_number: '2' }]
    expect(await buscarIntentoPrevio('a', 'idcliente1')).toEqual({
      tipo: 'existe',
      intento: { quizAttemptId: 41, classroomId: 3, assignmentId: null, attemptNumber: 2 },
    })
  })

  it('sin la columna de la 029: sin-columna (se guarda como siempre); otro error se propaga', async () => {
    m.error = { code: '42703' }
    expect(await buscarIntentoPrevio('a', 'idcliente1')).toEqual({ tipo: 'sin-columna' })
    m.error = new Error('conexión caída')
    await expect(buscarIntentoPrevio('a', 'idcliente1')).rejects.toThrow('conexión caída')
  })
})
