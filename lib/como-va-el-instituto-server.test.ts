import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, la076 } = vi.hoisted(() => ({ sqlMock: vi.fn(), la076: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/cursos-institucion-server', () => ({ tieneLa076ParaLeer: la076 }))

import { comoVaElInstituto } from './como-va-el-instituto-server'

const texto = (n: number) => (sqlMock.mock.calls[n][0] as TemplateStringsArray).join('?')
const fila = (o: Record<string, unknown>) => ({ programa_id: 1, nombre: 'P', entraron: 0, aceptaron: 0, dx_todos: 0, dx_aceptaron: 0, pr_todos: 0, pr_aceptaron: 0, ...o })

beforeEach(() => {
  sqlMock.mockReset()
  la076.mockReset()
  la076.mockResolvedValue(true)
})

describe('CX3 · comoVaElInstituto', () => {
  it('hace una sola consulta para N programas y filtra por institucion_id', async () => {
    sqlMock.mockResolvedValue([fila({ programa_id: 1 }), fila({ programa_id: 2 }), fila({ programa_id: 3 })])
    const r = await comoVaElInstituto(9)
    expect(sqlMock).toHaveBeenCalledTimes(1)
    expect(Array.isArray(r) && r).toHaveLength(3)
    expect(texto(0)).toContain('pc.institucion_id = ?')
    expect(sqlMock.mock.calls[0][1]).toBe(9)
  })

  it('la sentencia no nombra nombres, mails, temas, opiniones, cursos ni consentimientos de curso', async () => {
    for (const con076 of [true, false]) {
      sqlMock.mockReset()
      la076.mockResolvedValue(con076)
      sqlMock.mockResolvedValue([])
      await comoVaElInstituto(1)
      const t = texto(0)
      for (const prohibido of ['name', 'email', 'por_tema', 'opiniones_materia', 'cursos_institucion']) expect(t).not.toContain(prohibido)
      expect(t).not.toContain('compartir_con_profe,')
      expect(t.includes('curso_id')).toBe(con076)
    }
  })

  it('cuenta sobre todos, o solo sobre quienes aceptaron si no aceptaron 1 o 2 (como BR3)', async () => {
    sqlMock.mockResolvedValue([
      fila({ programa_id: 1, entraron: 10, aceptaron: 4, dx_todos: 7, dx_aceptaron: 2, pr_todos: 5, pr_aceptaron: 1 }),
      fila({ programa_id: 2, entraron: 5, aceptaron: 4, dx_todos: 5, dx_aceptaron: 3, pr_todos: 4, pr_aceptaron: 2 }),
      fila({ programa_id: 3, entraron: 0 }),
    ])
    const r = await comoVaElInstituto(1)
    expect(r).toEqual([
      { programaId: 1, nombre: 'P', entraron: 10, aceptaron: 4, sobre: 'todos', diagnostico: 7, practicaron: 5 },
      { programaId: 2, nombre: 'P', entraron: 5, aceptaron: 4, sobre: 'aceptaron', diagnostico: 3, practicaron: 2 },
      { programaId: 3, nombre: 'P', entraron: 0, aceptaron: 0, sobre: 'todos', diagnostico: 0, practicaron: 0 },
    ])
  })

  it('sin la migración: sin_migracion; otro error se propaga', async () => {
    sqlMock.mockRejectedValueOnce(Object.assign(new Error('column does not exist'), { code: '42703' }))
    expect(await comoVaElInstituto(1)).toBe('sin_migracion')
    sqlMock.mockRejectedValueOnce(new Error('caída'))
    await expect(comoVaElInstituto(1)).rejects.toThrow('caída')
  })
})
