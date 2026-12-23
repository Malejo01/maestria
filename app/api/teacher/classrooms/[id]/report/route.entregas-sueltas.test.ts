import { describe, expect, it, vi } from 'vitest'

/** EQB33.3 · La particular ve entregas de tareas mandadas a alumnos sueltos: también se cuentan. */
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => ({ id: 'monica', email: 'm@x' })) }))
vi.mock('@/lib/classrooms-server', () => ({
  getOwnedClassroom: vi.fn(async () => ({ id: 4, name: 'Lengua', subject_name: 'Lengua', nivel: 'Secundario', grado: '1' })),
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/alumnos-docente-server', () => ({ invitadosSinEntrarDelGrupo: vi.fn(async () => []) }))
vi.mock('@/lib/practica-extra-server', () => ({ practicasExtraDelGrupo: vi.fn(async () => new Map()) }))
vi.mock('@/lib/destinatarios-server', () => ({
  tareasConLista: vi.fn(async () => []),
  conDestinatarios: vi.fn(async (filas: Record<string, unknown>[]) => filas),
}))
const tarea = (id: number, extra: Record<string, unknown> = {}) => ({
  id, teacher_quiz_id: id, title: `T${id}`, question_count: 3, tipo: 'tarea', submitted_count: 1, attempt_count: 1,
  average_score: 8, solo_user_id: 'ana', solo_invitacion_id: null, destinatario: 'Ana', max_attempts: null, ...extra,
})
vi.mock('@/lib/db', () => ({
  sql: (strings: TemplateStringsArray) => {
    const texto = strings.join('?')
    // La consulta de alumnos ya excluye las individuales: por eso da 0.
    if (texto.includes('FROM classroom_members m')) return Promise.resolve([{ member_id: 1, user_id: 'ana', display_name: 'Ana', attempt_count: 0, tareas_hechas: 0, average_score: null, best_score: null, passed_count: 0 }])
    if (texto.includes('GROUP BY x.user_id, x.assignment_id')) {
      return Promise.resolve([
        { user_id: 'ana', assignment_id: 10, mejor: 8, aprobados: 1 },
        { user_id: 'ana', assignment_id: 11, mejor: '6', aprobados: 1 },
        { user_id: 'ana', assignment_id: 12, mejor: 6 }, // diagnóstico
        { user_id: 'se-fue', assignment_id: 10, mejor: 6 },
      ])
    }
    if (texto.includes('FROM classroom_assignments a')) return Promise.resolve([tarea(10), tarea(11), tarea(12, { tipo: 'diagnostico' })])
    return Promise.resolve([])
  },
}))

import { GET } from './route'
import { filasDelGrupo } from '@/components/docente/grupo/planilla-del-grupo'
import { informeConSueltas } from '@/components/docente/grupo/informe-con-sueltas'

describe('report · entregas con las mandadas a alumnos sueltos (EQB33.3)', () => {
  it('cuenta las de sus alumnos, sin diagnósticos ni quitados; el número del grupo no cambia', async () => {
    const { summary } = await (await GET(new Request('http://x'), { params: Promise.resolve({ id: '4' }) })).json()
    expect(summary.tareasEntregadas).toBe(0)
    expect(summary.tareasEntregadasConSueltas).toBe(2)
  })

  it('la columna suma lo mismo que el recuadro, y el promedio sale de las mismas entregas', async () => {
    const leido = await (await GET(new Request('http://x'), { params: Promise.resolve({ id: '4' }) })).json()
    const { students, summary } = informeConSueltas(leido)
    expect(filasDelGrupo(students).reduce((n, f) => n + f.resueltos, 0)).toBe(summary!.tareasEntregadas)
    expect(students[0]).toMatchObject({ tareasHechas: 2, averageScore: 7, bestScore: 8, passedCount: 2 })
    expect(summary).toMatchObject({ tareasEntregadas: 2, groupAverage: 7 })
    // Sin transformar (curso), como estaba.
    expect(leido.students[0]).toMatchObject({ tareasHechas: 0, averageScore: null })
    expect(leido.summary).toMatchObject({ tareasEntregadas: 0, groupAverage: null })
  })
})
