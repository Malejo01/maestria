import { describe, expect, it, vi } from 'vitest'

/** EQB36.1b · En la planilla de la tarea, el intento sin nada calificado cuenta y no da nota. */
const consultas: string[] = []
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => ({ id: 'laura', email: 'l@x' })) }))
vi.mock('@/lib/classrooms-server', () => ({ getOwnedClassroom: vi.fn(async () => ({ id: 4 })), parseOptionalDate: vi.fn(), parseOptionalPositiveInt: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/alumnos-docente-server', () => ({ invitadosSinEntrarDelGrupo: async () => [] }))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: async (filas: Record<string, unknown>[]) => filas }))
vi.mock('@/lib/en-vivo-server', () => ({ leerEnVivo: vi.fn(async () => null) }))
vi.mock('@/lib/db', () => ({
  sql: (partes: TemplateStringsArray) => {
    consultas.push(partes.join('?').replace(/\s+/g, ' '))
    return Promise.resolve([])
  },
}))

import { GET } from './route'
import { pendientesDelPromedio } from '@/lib/nota-parcial'

describe('EQB36.1b · «Quién hizo» y lo sin calificar', () => {
  it('la mejor nota y el promedio lo dejan afuera; los intentos lo cuentan', async () => {
    await GET(new Request('http://x'), { params: Promise.resolve({ id: '4', assignmentId: '10' }) })
    const consulta = consultas.find((c) => c.includes('AS intentos'))!
    expect(consulta).toContain('COUNT(a.id)::int AS intentos')
    expect(consulta).toContain('MAX(a.score) FILTER (WHERE a.total_questions > COALESCE(a.ungraded_answers, 0)) AS mejor')
    expect(consulta).toContain('AVG(a.score) FILTER (WHERE a.total_questions > COALESCE(a.ungraded_answers, 0)) AS promedio')
  })

  it('EQB36.1c · para los temas, entre intentos empatados en 0 gana el que tiene algo calificado', async () => {
    await GET(new Request('http://x'), { params: Promise.resolve({ id: '4', assignmentId: '10' }) })
    const consulta = consultas.find((c) => c.includes('json_agg'))!
    expect(consulta).toContain('ORDER BY (b.total_questions > COALESCE(b.ungraded_answers, 0)) DESC, b.score DESC NULLS LAST, b.completed_at DESC LIMIT 1')
  })
})

describe('EQB39.2 · lo que falta corregir de cada alumno en la tarea', () => {
  it('sale en la misma consulta de los intentos', async () => {
    await GET(new Request('http://x'), { params: Promise.resolve({ id: '4', assignmentId: '10' }) })
    const consulta = consultas.find((c) => c.includes('AS intentos'))!
    expect(consulta).toContain('COALESCE(SUM(a.ungraded_answers), 0)::int AS por_corregir')
  })
})

describe('EQB40.1 · con qué decide si la nota todavía puede cambiar', () => {
  it('pide el mejor intento completo y el tope de los que tienen pendientes', async () => {
    await GET(new Request('http://x'), { params: Promise.resolve({ id: '4', assignmentId: '10' }) })
    const consulta = consultas.find((c) => c.includes('AS intentos'))!
    expect(consulta).toContain('AS mejor_completo')
    expect(consulta).toContain('AS tope_pendiente')
  })
})

describe('EQB40.1b · el promedio puede cambiar aunque la mejor nota no', () => {
  it('cuenta todo lo pendiente, sin mirar el mejor intento', () => {
    expect(pendientesDelPromedio({ sin_calificar: '2', mejor_completo: 10, tope_pendiente: 6 })).toBe(2)
    expect(pendientesDelPromedio({ sin_calificar: 0 })).toBe(0)
  })
})
