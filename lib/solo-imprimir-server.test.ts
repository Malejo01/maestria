import { beforeEach, describe, expect, it, vi } from 'vitest'

/** ux79 · Qué programas del instituto todavía no le mandan tareas a nadie (la tarjeta del curso lo dice). */
const m = vi.hoisted(() => ({ sql: vi.fn(), materias: vi.fn() }))
vi.mock('./db', () => ({ sql: m.sql }))
vi.mock('./plan-del-curso-server', () => ({ materiasDeSusCursos: m.materias }))
vi.mock('./observability', () => ({ captureRouteFailure: vi.fn() }))

import { programasSoloImprimir } from './solo-imprimir-server'

const materia = (programaId: number, materiaId: number, grupoId: number | null) => ({ programaId, materiaId, grupoId })
const grupo = (grupo_id: number, member_count = 0, status = 'open') => ({ grupo_id, status, member_count })

beforeEach(() => {
  m.sql.mockReset().mockResolvedValue([])
  m.materias.mockReset().mockResolvedValue({ programas: [], materias: [] })
})

describe('programasSoloImprimir', () => {
  it('sin materia, o sin grupo con miembros: el programa entra; con miembros: no', async () => {
    // 1 sin materia, 2 con materia sin grupo, 3 con un grupo con miembros, 4 con dos materias y miembros solo en una,
    // 5 con miembros en un grupo cerrado.
    m.materias.mockResolvedValue({
      programas: [1, 2, 3, 4, 5],
      materias: [materia(2, 20, null), materia(3, 30, 300), materia(4, 40, 400), materia(4, 41, 401), materia(5, 50, 500)],
    })
    m.sql.mockResolvedValue([grupo(300, 1), grupo(400), grupo(401, 2), grupo(500, 3, 'closed')])
    expect(await programasSoloImprimir('doc', [1, 2, 3, 3, 4, 5])).toEqual([1, 2, 5])
    expect(m.sql).toHaveBeenCalledTimes(1)
  })

  it('sin grupos no consulta los grupos; de un programa que no se miró no se afirma nada', async () => {
    m.materias.mockResolvedValue({ programas: [1], materias: [] })
    expect(await programasSoloImprimir('doc', [1, 9])).toEqual([1])
    expect(m.sql).not.toHaveBeenCalled()
  })

  it('una materia que se puede mandar y otra solo de imprimir: el programa no entra, y la materia del programa no se lee acá', async () => {
    m.materias.mockResolvedValue({ programas: [4], materias: [materia(4, 40, 400), materia(4, 41, 401)] })
    // Si alguien vuelve a leer `teacher_programs` desde acá, recibe las mismas dos materias (y el test lo ve).
    m.sql.mockImplementation(async (partes: TemplateStringsArray) =>
      partes.join('?').includes('teacher_programs')
        ? [{ programa_id: 4, teacher_program_id: 40, status: 'open', member_count: 0 }, { programa_id: 4, teacher_program_id: 41, status: 'open', member_count: 2 }]
        : [grupo(400), grupo(401, 2)],
    )
    expect(await programasSoloImprimir('doc', [4])).toEqual([])
    expect(m.sql.mock.calls.map((c) => (c[0] as TemplateStringsArray).join('?')).join(' ')).not.toContain('teacher_programs')
  })

  it('si la lectura falla, no se dice nada', async () => {
    m.materias.mockRejectedValue(new Error('x'))
    expect(await programasSoloImprimir('doc', [1])).toEqual([])
  })
})
