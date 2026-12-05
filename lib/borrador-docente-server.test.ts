import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock } = vi.hoisted(() => ({ sqlMock: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))

import { cuestionarioEsBorrador, marcarBorrador, olvidarLa058, respuestaDeBorrador, tieneLa058 } from './borrador-docente-server'
import { BORRADOR } from './textos'

let hayColumna = true
let borradorEnBase: string | null = 'true'
const consultas: string[] = []

beforeEach(() => {
  vi.clearAllMocks()
  olvidarLa058()
  consultas.length = 0
  hayColumna = true
  borradorEnBase = 'true'
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    consultas.push(q)
    if (q.includes('information_schema.columns')) return [{ marca: hayColumna }]
    if (q.includes("->> 'borrador'")) return [{ borrador: borradorEnBase }]
    return []
  })
})

describe('la válvula de la 058', () => {
  it('con la columna, lee y escribe el borrador', async () => {
    expect(await tieneLa058()).toBe(true)
    expect(await cuestionarioEsBorrador(5, 'doc')).toBe(true)
    expect(await marcarBorrador(5, 'doc', false)).toBe(true)
    expect(consultas.some((q) => q.includes('UPDATE teacher_quizzes SET borrador'))).toBe(true)
  })

  it('sin la columna, nada es borrador y no escribe: todo anda como antes', async () => {
    hayColumna = false
    expect(await cuestionarioEsBorrador(5, 'doc')).toBe(false)
    expect(await marcarBorrador(5, 'doc', true)).toBe(false)
    expect(consultas.every((q) => !q.includes('UPDATE') && !q.includes("->> 'borrador'"))).toBe(true)
  })

  it('si la consulta falla, se comporta como sin columna', async () => {
    sqlMock.mockRejectedValue(new Error('caída'))
    expect(await tieneLa058()).toBe(false)
    expect(await cuestionarioEsBorrador(5, 'doc')).toBe(false)
  })

  it('un cuestionario ya listo no es borrador', async () => {
    borradorEnBase = 'false'
    expect(await cuestionarioEsBorrador(5, 'doc')).toBe(false)
  })

  it('el 409 explica qué hacer', async () => {
    const res = respuestaDeBorrador()
    expect(res.status).toBe(409)
    expect((await res.json()).error).toBe(BORRADOR.noSePuede)
  })
})
