/** L69-6 · Las guardadas también se leen con tope, por materia o justo las pedidas. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const sqlMock = vi.hoisted(() => vi.fn())
vi.mock('@/lib/db', () => ({ sql: sqlMock }))

import { leerGuardadas, materiasConGuardadas, olvidarLa061 } from './banco-guardadas-server'

const texto = (n: number) => (sqlMock.mock.calls[n][0] as TemplateStringsArray).join('?')

beforeEach(() => {
  olvidarLa061()
  sqlMock.mockReset()
  sqlMock.mockResolvedValue([])
  sqlMock.mockResolvedValueOnce([{ tabla: 'banco_guardadas' }])
})

describe('leerGuardadas · tope', () => {
  it('limita a lo pedido y filtra por materia, sin perder las que no tienen', async () => {
    await leerGuardadas('docente-1', { cuantas: 301, materiaId: 4 })
    expect(texto(1)).toMatch(/materia_id IS NULL OR materia_id = \?/)
    expect(sqlMock.mock.calls[1].slice(1)).toContain(301)
    expect(sqlMock.mock.calls[1].slice(1)).toContain('docente-1')
  })

  it('con ids, justo esas y siempre de quien pide', async () => {
    await leerGuardadas('docente-1', { ids: [7, 9] })
    expect(texto(1)).toContain('teacher_id = ?')
    expect(sqlMock.mock.calls[1].slice(1)).toContainEqual([7, 9])
  })

  it('las materias con guardadas salen como números', async () => {
    sqlMock.mockResolvedValueOnce([{ id: 4 }])
    expect(await materiasConGuardadas('docente-1')).toEqual([4])
    expect(texto(1)).toContain('DISTINCT materia_id')
  })
})
