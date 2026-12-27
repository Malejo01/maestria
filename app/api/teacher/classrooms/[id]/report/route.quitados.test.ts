import { describe, expect, it, vi } from 'vitest'

/** EQB36.3 · «Entregaron» no cuenta a quien ya no está en el grupo, como el encabezado. */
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

// Ana sigue en el grupo; a Beto lo quitaron. Los dos entregaron las dos tareas (una del grupo y una suelta para Beto).
const activos = ['ana']
const intentos = [
  { assignment_id: 10, user_id: 'ana', score: 9 },
  { assignment_id: 10, user_id: 'beto', score: 3 },
  { assignment_id: 11, user_id: 'beto', score: 5 },
]
/** ¿La consulta pide que quien hizo el intento (`alias`) sea miembro activo del grupo? */
const soloActivos = (texto: string, alias: string) =>
  new RegExp(`${alias}\\.assignment_id = a\\.id\\s+AND EXISTS \\(\\s*SELECT 1 FROM classroom_members (\\w+)\\s+WHERE \\1\\.classroom_id = a\\.classroom_id AND \\1\\.user_id = ${alias}\\.user_id AND \\1\\.status = 'active'`).test(texto)

vi.mock('@/lib/db', () => ({
  sql: (strings: TemplateStringsArray) => {
    const texto = strings.join('?')
    if (texto.includes('FROM classroom_members m')) return Promise.resolve([{ member_id: 1, user_id: 'ana', display_name: 'Ana', attempt_count: 1, tareas_hechas: 1, average_score: 9, best_score: 9, passed_count: 0, last_attempt_at: null }])
    if (texto.includes('FROM classroom_assignments a')) {
      const tarea = (id: number, solo: string | null) => {
        const de = intentos.filter((i) => i.assignment_id === id)
        const contados = de.filter((i) => !soloActivos(texto, 'att') || activos.includes(i.user_id))
        const conNota = de.filter((i) => !soloActivos(texto, 'inner_att') || activos.includes(i.user_id))
        return {
          id, teacher_quiz_id: id, title: `T${id}`, question_count: 3, tipo: 'tarea', max_attempts: null,
          solo_user_id: solo, solo_invitacion_id: null, destinatario: solo,
          submitted_count: new Set(contados.map((i) => i.user_id)).size,
          attempt_count: contados.length,
          average_score: conNota.length ? conNota.reduce((n, i) => n + i.score, 0) / conNota.length : null,
        }
      }
      const varios = (id: number, ...quienes: string[]) => ({ ...tarea(id, null), para_varios: true, destinatarios: quienes.map((u) => ({ user_id: u, invitation_id: null })) })
      return Promise.resolve([tarea(10, null), tarea(11, 'beto'), tarea(12, 'ana'), varios(13, 'ana', 'beto'), varios(14, 'beto')])
    }
    if (texto.includes('CROSS JOIN (VALUES (false), (true))')) {
      // Ana acertó 3 de 3; Beto, el quitado, 0 de 3 en el mismo tema.
      const filtra = /AND EXISTS \(\s*SELECT 1 FROM classroom_members (\w+)\s+WHERE \1\.classroom_id = att\.classroom_id AND \1\.user_id = att\.user_id AND \1\.status = 'active'\)\s+AND \(att\.assignment_id IS NULL/.test(texto)
      const fila = { topic_name: 'Fracciones', total: filtra ? 3 : 6, correct: 3, student_count: filtra ? 1 : 2, tareas: 1, practicas: 0, fechas: ['2026-12-20'] }
      return Promise.resolve([{ ...fila, con_sueltas: false }, { ...fila, con_sueltas: true }])
    }
    // EQB40.1: Ana y Beto (quitado) tienen algo sin corregir en la 10.
    if (texto.includes('GROUP BY x.user_id, x.assignment_id')) return Promise.resolve([{ user_id: 'ana', assignment_id: 10, mejor: 9, sin_calificar: 2 }, { user_id: 'beto', assignment_id: 10, mejor: 3, sin_calificar: 5 }])
    return Promise.resolve([])
  },
}))

import { GET } from './route'
import { tareasParaImprimir } from '@/lib/informe-para-imprimir'

describe('report · entregas de quien ya no está en el grupo (EQB36.3)', () => {
  const leer = async () => (await GET(new Request('http://x'), { params: Promise.resolve({ id: '4' }) })).json()

  it('una tarea del grupo con 2 entregas, una de un alumno quitado, cuenta 1', async () => {
    const { assignments } = await leer()
    expect(assignments[0]).toMatchObject({ submittedCount: 1, pendingCount: 0, attemptCount: 1, averageScore: 9 })
  })

  it('EQB36.3c · sin destinatarios activos (suelta o de varios) viene igual, marcada y sin pendientes; la hoja no la lleva', async () => {
    const { assignments } = await leer()
    expect(assignments.map((a: { id: number }) => a.id)).toEqual([10, 11, 12, 13, 14])
    expect(assignments.filter((a: { sinDestinatariosActivos?: boolean }) => a.sinDestinatariosActivos).map((a: { id: number }) => a.id)).toEqual([11, 14])
    expect(assignments[1]).toMatchObject({ individual: true, submittedCount: 0, pendingCount: 0 })
    expect(assignments[4]).toMatchObject({ deVarios: true, destinatariosTotal: 0, pendingCount: 0 })
    expect(tareasParaImprimir(assignments, 1, new Date(), true).map((f) => f[0])).toEqual(['T10', 'T12', 'T13'])
  })

  it('EQB38.1 · dice cuántos destinatarios se eligieron, estén o no', async () => {
    const { assignments } = await leer()
    expect(assignments.map((a: { destinatariosElegidos: number | null }) => a.destinatariosElegidos)).toEqual([null, 1, 1, 2, 1])
  })

  it('EQB36.3d · los temas, del grupo y con las sueltas, tampoco cuentan a quien ya no está', async () => {
    const { topics, topicsConSueltas, summary } = await leer()
    for (const temas of [topics, topicsConSueltas]) expect(temas[0]).toMatchObject({ total: 3, correct: 3, accuracy: 1, studentCount: 1 })
    expect(summary).toMatchObject({ weakTopicCount: 0, weakTopicCountConSueltas: 0 })
  })

  it('EQB36.3b · a la de varios que le quedan algunos dice «N de M» sobre los activos', async () => {
    const { assignments } = await leer()
    expect(assignments[3]).toMatchObject({ deVarios: true, destinatariosTotal: 1, submittedCount: 0, pendingCount: 1 })
  })
})

describe('report · EQB40.1 · lo pendiente de cada tarea', () => {
  it('suma lo de los miembros activos; sin nada, no viene', async () => {
    const { assignments } = await (await GET(new Request('http://x'), { params: Promise.resolve({ id: '4' }) })).json()
    expect(assignments[0].porCorregir).toBe(2)
    expect(assignments[1]).not.toHaveProperty('porCorregir')
  })
})
