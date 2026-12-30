import { describe, expect, it, vi } from 'vitest'

/** EQB4.2 · La planilla del grupo trae la mejor nota de cada alumno por tarea, con una sola consulta. */
const consultas: string[] = []
let fallanLasNotas = false

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => ({ id: 'irina', email: 'i@x' })) }))
vi.mock('@/lib/classrooms-server', () => ({
  getOwnedClassroom: vi.fn(async () => ({ id: 4, name: '3.º B', subject_name: 'Matemática', nivel: 'Secundario', grado: '3' })),
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/alumnos-docente-server', () => ({ invitadosSinEntrarDelGrupo: vi.fn(async () => []) }))
vi.mock('@/lib/practica-extra-server', () => ({ practicasExtraDelGrupo: vi.fn(async () => new Map()) }))
vi.mock('@/lib/destinatarios-server', () => ({
  tareasConLista: vi.fn(async () => []),
  conDestinatarios: vi.fn(async (filas: Record<string, unknown>[]) => filas),
}))
vi.mock('@/lib/db', () => ({
  sql: (strings: TemplateStringsArray) => {
    const texto = strings.join('?')
    consultas.push(texto)
    if (texto.includes('FROM classroom_members m')) {
      return Promise.resolve([
        { member_id: 1, user_id: 'ana', display_name: 'Ana', is_verified: true, attempt_count: 2 },
        { member_id: 2, user_id: 'beto', display_name: 'Beto', is_verified: true, attempt_count: 0 },
      ])
    }
    if (texto.includes('GROUP BY x.user_id, x.assignment_id')) {
      if (fallanLasNotas) return Promise.reject(new Error('caída'))
      return Promise.resolve([
        { user_id: 'ana', assignment_id: 10, mejor: '8.5' },
        { user_id: 'ana', assignment_id: 11, mejor: 6, sin_calificar: 2 },
        { user_id: 'beto', assignment_id: 10, mejor: null, aprobados: 0, intentos: 1 },
      ])
    }
    return Promise.resolve([])
  },
}))

import { GET } from './route'

describe('report · notasPorTarea (EQB4.2)', () => {
  it('cada alumno trae su mejor nota por tarea, y la que espera corrección figura sin nota (EQB36.1b)', async () => {
    const { students } = await (await GET(new Request('http://x'), { params: Promise.resolve({ id: '4' }) })).json()
    expect(students[0].notasPorTarea).toEqual({ '10': 8.5, '11': 6 })
    expect(students[1].notasPorTarea).toEqual({ '10': null })
    // EQB36.1b: cuenta como hecha y no promedia.
    expect(students[1].conSueltas).toMatchObject({ tareasHechas: 1, averageScore: null, bestScore: null })
    expect(consultas.filter((c) => c.includes('GROUP BY x.user_id, x.assignment_id'))).toHaveLength(1)
  })
})

describe('report · lo sin calificar no promedia (EQB36.1b)', () => {
  it('el promedio, la mejor nota, el promedio de la tarea y las notas por tarea lo dejan afuera', async () => {
    consultas.length = 0
    await GET(new Request('http://x'), { params: Promise.resolve({ id: '4' }) })
    const sql = consultas.join(' ').replace(/\s+/g, ' ')
    expect(sql).toContain('AND x.total_questions > COALESCE(x.ungraded_answers, 0)')
    expect(sql).toContain('MAX(a.score) FILTER (WHERE a.total_questions > COALESCE(a.ungraded_answers, 0) AND')
    expect(sql).toContain('AND inner_att.total_questions > COALESCE(inner_att.ungraded_answers, 0)')
    expect(sql).toContain('MAX(x.score) FILTER (WHERE x.total_questions > COALESCE(x.ungraded_answers, 0)) AS mejor')
  })
})

describe('report · lo que falta corregir por tarea (EQB39.2)', () => {
  it('viene solo en quien tiene algo pendiente, de la misma consulta', async () => {
    consultas.length = 0
    const { students } = await (await GET(new Request('http://x'), { params: Promise.resolve({ id: '4' }) })).json()
    expect(students[0].porCorregirPorTarea).toEqual({ '11': 2 })
    expect(students[1]).not.toHaveProperty('porCorregirPorTarea')
    expect(consultas.filter((c) => c.includes('AS sin_calificar'))).toHaveLength(1)
  })
})

describe('report · EQJ4', () => {
  it('si no se pueden leer las notas, contesta error: nunca una planilla sin notas', async () => {
    fallanLasNotas = true
    const res = await GET(new Request('http://x'), { params: Promise.resolve({ id: '4' }) })
    fallanLasNotas = false
    expect(res.status).toBe(500)
    expect(await res.json()).not.toHaveProperty('students')
  })
})

describe('report · EQB40.1', () => {
  it('cada tarea dice cuántas respuestas le faltan corregir, sumando a sus alumnos', async () => {
    const { assignments } = await (await GET(new Request('http://x'), { params: Promise.resolve({ id: '4' }) })).json()
    expect(assignments).toEqual([])
    const sqlEnviado = consultas.join(' ')
    expect(sqlEnviado).toContain('AS mejor_completo')
    expect(sqlEnviado).toContain('AS tope_pendiente')
  })
})
