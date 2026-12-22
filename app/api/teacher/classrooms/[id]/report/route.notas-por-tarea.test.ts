import { describe, expect, it, vi } from 'vitest'

/** EQB4.2 · La planilla del grupo trae la mejor nota de cada alumno por tarea, con una sola consulta. */
const consultas: string[] = []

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
      return Promise.resolve([
        { user_id: 'ana', assignment_id: 10, mejor: '8.5' },
        { user_id: 'ana', assignment_id: 11, mejor: 6 },
      ])
    }
    return Promise.resolve([])
  },
}))

import { GET } from './route'

describe('report · notasPorTarea (EQB4.2)', () => {
  it('cada alumno trae su mejor nota por tarea, y quien no entregó, vacío', async () => {
    const { students } = await (await GET(new Request('http://x'), { params: Promise.resolve({ id: '4' }) })).json()
    expect(students[0].notasPorTarea).toEqual({ '10': 8.5, '11': 6 })
    expect(students[1].notasPorTarea).toEqual({})
    expect(consultas.filter((c) => c.includes('GROUP BY x.user_id, x.assignment_id'))).toHaveLength(1)
  })
})
