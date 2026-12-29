import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L48-5 (J2): la fila de uso dice de qué materia es. Sin la 085, todo como antes. */
const { sqlMock } = vi.hoisted(() => ({ sqlMock: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))

import { CuentaInexistente, startAiUsage } from './ai-usage'

const uso = { userId: 'doc', isGuest: false, bucket: 'quiz_generation' as const, model: 'm' }
const texto = (i: number) => (sqlMock.mock.calls[i][0] as TemplateStringsArray).join('?')

beforeEach(() => {
  sqlMock.mockReset()
  sqlMock.mockResolvedValue([{ id: 7 }])
})

describe('startAiUsage con materia', () => {
  it('la anota solo si es de quien paga la llamada', async () => {
    expect(await startAiUsage({ ...uso, materiaId: 12 })).toBe(7)
    expect(texto(0)).toContain('teacher_program_id')
    expect(texto(0)).toContain('FROM teacher_programs WHERE id = ? AND user_id = ?')
    expect(sqlMock.mock.calls[0].slice(1)).toEqual(['doc', false, 'quiz_generation', 'm', 12, 'doc'])
  })

  it.each([undefined, null, 0, -1, 1.5, 3_000_000_000, Number.NaN])('sin materia válida (%s) el INSERT es el de siempre', async (materiaId) => {
    await startAiUsage({ ...uso, materiaId })
    expect(texto(0)).not.toContain('teacher_program_id')
  })

  it('sin la columna (42703) se reintenta sin ella', async () => {
    sqlMock.mockRejectedValueOnce(Object.assign(new Error('no existe'), { code: '42703' }))
    expect(await startAiUsage({ ...uso, materiaId: 12 })).toBe(7)
    expect(sqlMock).toHaveBeenCalledTimes(2)
    expect(texto(1)).not.toContain('teacher_program_id')
  })

  it('la cuenta borrada sigue avisando, con o sin materia', async () => {
    sqlMock.mockRejectedValue(Object.assign(new Error('fk'), { code: '23503' }))
    await expect(startAiUsage({ ...uso, materiaId: 12 })).rejects.toBeInstanceOf(CuentaInexistente)
  })
})
