import { beforeEach, describe, expect, it, vi } from 'vitest'

/** AT3 · «Quién falta» cuenta a los invitados que no entraron, sólo en las tareas de todo el grupo. */
const { invitadosSinEntrarDelGrupo } = vi.hoisted(() => ({ invitadosSinEntrarDelGrupo: vi.fn() }))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => ({ id: 'irina', email: 'i@x' })) }))
vi.mock('@/lib/classrooms-server', () => ({
  getOwnedClassroom: vi.fn(async () => ({ id: 4, name: '3.º B', subject_name: 'Matemática', nivel: 'Secundario', grado: '3' })),
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/alumnos-docente-server', () => ({ invitadosSinEntrarDelGrupo }))
vi.mock('@/lib/practica-extra-server', () => ({ practicasExtraDelGrupo: vi.fn(async () => new Map()) }))
vi.mock('@/lib/destinatarios-server', () => ({
  tareasConLista: vi.fn(async () => []),
  // La tarea 11 es «para varios» (052): la lista trae a Ana; la 10 es del grupo.
  conDestinatarios: vi.fn(async (filas: Record<string, unknown>[]) =>
    filas.map((f) => (f.id === 11 ? { ...f, para_varios: true, destinatarios: [{ user_id: 'ana' }] } : f)),
  ),
}))
vi.mock('@/lib/db', () => ({
  sql: (strings: TemplateStringsArray) => {
    const texto = strings.join('?')
    if (texto.includes('FROM classroom_members m')) {
      return Promise.resolve([
        { member_id: 1, user_id: 'ana', display_name: 'Ana', is_verified: true, attempt_count: 1 },
        { member_id: 2, user_id: 'beto', display_name: 'Beto', is_verified: true, attempt_count: 0 },
      ])
    }
    if (texto.includes('FROM classroom_assignments a')) {
      const fila = (id: number, entregaron: number) => ({ id, teacher_quiz_id: id, title: `Tarea ${id}`, question_count: 5, submitted_count: entregaron, attempt_count: entregaron })
      return Promise.resolve([fila(10, 1), fila(11, 1)])
    }
    return Promise.resolve([])
  },
}))

import { GET } from './route'

const leer = async () => (await GET(new Request('http://x'), { params: Promise.resolve({ id: '4' }) })).json()

beforeEach(() => {
  invitadosSinEntrarDelGrupo.mockReset()
})

describe('report · pendingCount con invitados (AT3)', () => {
  it('la tarea del grupo suma a los invitados que no entraron; la de destinatarios, no', async () => {
    invitadosSinEntrarDelGrupo.mockResolvedValue([{ id: 1, nombre: 'Camila' }, { id: 2, nombre: 'Dani' }])
    const { assignments, summary, invitados } = await leer()
    expect(invitados).toEqual([{ id: 1, nombre: 'Camila' }, { id: 2, nombre: 'Dani' }])
    const porId = new Map(assignments.map((a: { id: number }) => [a.id, a]))
    // Del grupo: 2 miembros + 2 invitados - 1 entregó = 3.
    expect((porId.get(10) as { pendingCount: number }).pendingCount).toBe(3)
    // Para varios (sólo Ana, que entregó): nadie falta, los invitados no cuentan.
    expect((porId.get(11) as { pendingCount: number }).pendingCount).toBe(0)
    expect(summary.invitedCount).toBe(2)
    // EQB27.3b: Beto, que no hizo nada, y los dos invitados: lo mismo que el filtro «No respondieron nada».
    expect(summary.inactiveCount).toBe(3)
  })

  it('si la lectura de invitados falla, vuelve al conteo de antes', async () => {
    invitadosSinEntrarDelGrupo.mockRejectedValue(new Error('x'))
    const { assignments, summary } = await leer()
    expect(assignments.find((a: { id: number }) => a.id === 10).pendingCount).toBe(1)
    expect(summary.invitedCount).toBe(0)
  })
})
