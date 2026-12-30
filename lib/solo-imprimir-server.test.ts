import { beforeEach, describe, expect, it, vi } from 'vitest'

/** ux79 · Qué programas del instituto todavía no le mandan tareas a nadie (la tarjeta del curso lo dice). */
const m = vi.hoisted(() => ({ sql: vi.fn() }))
vi.mock('./db', () => ({ sql: m.sql }))
vi.mock('./observability', () => ({ captureRouteFailure: vi.fn() }))

import { programasSoloImprimir } from './solo-imprimir-server'

beforeEach(() => {
  m.sql.mockReset().mockResolvedValue([])
})
const fila = (programa_id: number, materia: number | null, member_count = 0, status: string | null = 'open') => ({ programa_id, teacher_program_id: materia, status, member_count })

describe('programasSoloImprimir', () => {
  it('sin materia, o sin grupo con miembros: el programa entra; con miembros: no', async () => {
    // 1 sin materia, 2 con materia sin grupo, 3 con un grupo con miembros, 4 con dos materias y miembros solo en una.
    m.sql.mockResolvedValue([fila(2, 20, 0, null), fila(3, 30, 1), fila(4, 40, 0), fila(4, 41, 2)])
    expect(await programasSoloImprimir('doc', [1, 2, 3, 3, 4])).toEqual([1, 2])
    expect(m.sql).toHaveBeenCalledTimes(1)
  })

  it('si la lectura falla, no se dice nada', async () => {
    m.sql.mockRejectedValue(new Error('x'))
    expect(await programasSoloImprimir('doc', [1])).toEqual([])
  })
})
