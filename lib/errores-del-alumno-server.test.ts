import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock } = vi.hoisted(() => ({ sqlMock: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))

import { leerErroresDelAlumno } from './errores-del-alumno-server'

/**
 * LS279b · Los errores del alumno que ve un docente salen acotados a SUS grupos (el comportamiento real, con dos docentes, lo
 * prueba tests/errores-por-docente-staging.test.ts contra la base). Acá: que la consulta lleve la prueba y los parámetros justos.
 */
beforeEach(() => {
  vi.clearAllMocks()
  sqlMock.mockResolvedValue([])
})

const base = { userId: 'alumno', docenteId: 'docente-a', materias: ['Matemática'], soloAbiertos: true, conPista: false }

describe('leerErroresDelAlumno', () => {
  it('sin materias no consulta', async () => {
    expect(await leerErroresDelAlumno({ ...base, materias: [] })).toEqual([])
    expect(sqlMock).not.toHaveBeenCalled()
  })

  it('un error cuenta solo si hay una respuesta del alumno en ese tema, en un intento de un grupo de ESE docente', async () => {
    await leerErroresDelAlumno(base)
    const [partes, ...valores] = sqlMock.mock.calls[0] as [TemplateStringsArray, ...unknown[]]
    const consulta = partes.join('?')
    expect(consulta).toMatch(/EXISTS\s*\(/)
    expect(consulta).toMatch(/JOIN classrooms c ON c\.id = att\.classroom_id/)
    expect(consulta).toMatch(/c\.teacher_id = \?/)
    expect(consulta).toMatch(/ans\.topic_name = m\.topic_name/)
    expect(consulta).toMatch(/att\.user_id = m\.user_id/)
    // alumno, materias, soloAbiertos, conPista, docente, grupo (dos veces), límite
    expect(valores).toEqual(['alumno', ['Matemática'], true, false, 'docente-a', null, null, null])
  })

  it('una vista de un solo grupo lo pasa, y el límite también', async () => {
    await leerErroresDelAlumno({ ...base, classroomId: 7, conPista: true, soloAbiertos: false, limite: 10 })
    const valores = (sqlMock.mock.calls[0] as unknown[]).slice(1)
    expect(valores).toEqual(['alumno', ['Matemática'], false, true, 'docente-a', 7, 7, 10])
  })
})
