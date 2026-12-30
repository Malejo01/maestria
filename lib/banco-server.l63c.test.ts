/** L63 · El conteo del banco de una materia: solo lo de quien pide, sin borradores ni la materia de ejemplo. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const sqlMock = vi.hoisted(() => vi.fn())
vi.mock('@/lib/db', () => ({ sql: sqlMock }))

import { contarEnElBanco } from './banco-server'

const consulta = (n: number) => (sqlMock.mock.calls[n][0] as string[]).join('?')
beforeEach(() => sqlMock.mockReset())

describe('contarEnElBanco', () => {
  it('con preguntas en tareas, el número y una sola consulta', async () => {
    sqlMock.mockResolvedValueOnce([{ n: 12 }])
    expect(await contarEnElBanco('docente-1', 11)).toBe(12)
    expect(sqlMock).toHaveBeenCalledTimes(1)
    expect(consulta(0)).toContain('jsonb_array_length(q.questions)')
    expect(consulta(0)).toMatch(/q\.user_id = \?[\s\S]*q\.teacher_program_id = \?/)
    expect(consulta(0)).toContain("'borrador'")
    expect(consulta(0)).toContain("'ejemplo'")
    expect(sqlMock.mock.calls[0].slice(1)).toEqual(['docente-1', 11])
  })

  it('sin tareas, cuenta las guardadas de esa materia', async () => {
    sqlMock.mockResolvedValueOnce([{ n: 0 }]).mockResolvedValueOnce([{ n: 2 }])
    expect(await contarEnElBanco('docente-1', 11)).toBe(2)
    expect(consulta(1)).toMatch(/FROM banco_guardadas WHERE teacher_id = \? AND materia_id = \?/)
  })

  it('sin la tabla de guardadas (061), 0', async () => {
    sqlMock.mockResolvedValueOnce([{ n: 0 }]).mockRejectedValueOnce(Object.assign(new Error('no existe'), { code: '42P01' }))
    expect(await contarEnElBanco('docente-1', 11)).toBe(0)
  })
})
