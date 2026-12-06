import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock } = vi.hoisted(() => ({ sqlMock: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))

import { cuestionarioEsBorrador, frenoPorBorrador, marcarBorrador, olvidarLa058, respuestaDeBorrador, tieneLa058 } from './borrador-docente-server'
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
    if (q.includes('UPDATE teacher_quizzes SET borrador')) return [{ id: 5 }]
    return []
  })
})

describe('la válvula de la 058', () => {
  it('con la columna, lee y escribe el borrador', async () => {
    expect(await tieneLa058()).toBe(true)
    expect(await cuestionarioEsBorrador(5, 'doc')).toBe(true)
    expect(await marcarBorrador(5, 'doc', false)).toBe('hecho')
    expect(consultas.some((q) => q.includes('UPDATE teacher_quizzes SET borrador'))).toBe(true)
  })

  it('sin la columna: marcar no escribe, y leer no usa la válvula (to_jsonb da NULL)', async () => {
    hayColumna = false
    borradorEnBase = null
    expect(await cuestionarioEsBorrador(5, 'doc')).toBe(false)
    expect(await marcarBorrador(5, 'doc', true)).toBe('sin058')
    expect(consultas.some((q) => q.includes('UPDATE'))).toBe(false)
  })

  it('marcar un cuestionario que no es del docente: «ninguna»', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) =>
      partes.join('?').includes('information_schema') ? [{ marca: true }] : [],
    )
    expect(await marcarBorrador(5, 'otro', false)).toBe('ninguna')
  })

  it('falla CERRADO: si la consulta falla, el error sube y el freno responde 503', async () => {
    sqlMock.mockRejectedValue(new Error('caída'))
    await expect(cuestionarioEsBorrador(5, 'doc')).rejects.toThrow('caída')
    const freno = await frenoPorBorrador(5, 'doc')
    expect(freno?.status).toBe(503)
  })

  it('el freno: 409 si es borrador, nada si no', async () => {
    expect((await frenoPorBorrador(5, 'doc'))?.status).toBe(409)
    borradorEnBase = 'false'
    expect(await frenoPorBorrador(5, 'doc')).toBeNull()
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
