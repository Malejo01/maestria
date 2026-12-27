import { describe, expect, it } from 'vitest'
import { entregasPorCurso } from './entregas-por-curso'

const grupo = { soloUserId: null, soloInvitacionId: null }
const asignacion = (id: number, classroomId: number, extra: Record<string, unknown> = {}) => ({ id, classroomId, quizId: 9, venceEl: null, destinatario: grupo, diagnostico: false, ...extra })
const miembros = [
  { classroomId: 1, userId: 'ana', entro: '2026-12-01T00:00:00Z' },
  { classroomId: 1, userId: 'bruno', entro: '2026-12-01T00:00:00Z' },
  { classroomId: 1, userId: 'tarde', entro: '2026-12-20T00:00:00Z' },
  { classroomId: 1, userId: 'docente', entro: '2026-12-01T00:00:00Z' },
  { classroomId: 2, userId: 'dani', entro: '2026-12-01T00:00:00Z' },
]

describe('EQD7.2 · una tarea en varios cursos', () => {
  it('cuenta como la página del curso: tardíos, bajas, invitados y sin la docente en «de N»', () => {
    const r = entregasPorCurso(
      {
        asignaciones: [asignacion(10, 1, { venceEl: '2026-12-10T00:00:00Z' }), asignacion(11, 2)],
        miembros,
        // «baja» ya no está en el curso: ni cuenta ni promedia.
        notas: [{ assignmentId: 10, userId: 'ana', mejor: 8 }, { assignmentId: 10, userId: 'baja', mejor: 2 }],
        invitados: [{ classroomId: 1, id: 1, creadaEl: '2026-12-01T00:00:00Z' }],
      },
      'docente',
    )
    expect(r.get('9|1')).toEqual({ entregaron: 1, de: 3, promedio: 8 })
    expect(r.get('9|2')).toEqual({ entregaron: 0, de: 1, promedio: null })
  })

  it('dos envíos al mismo curso: vale el más nuevo; un diagnóstico no lleva promedio; sin nota calificada tampoco', () => {
    const r = entregasPorCurso(
      {
        asignaciones: [asignacion(20, 1), asignacion(21, 1), asignacion(22, 2, { diagnostico: true })],
        miembros,
        notas: [{ assignmentId: 20, userId: 'ana', mejor: 10 }, { assignmentId: 21, userId: 'bruno', mejor: null }, { assignmentId: 22, userId: 'dani', mejor: 5 }],
        invitados: [],
      },
      'docente',
    )
    expect(r.get('9|1')).toEqual({ entregaron: 1, de: 3, promedio: null })
    expect(r.get('9|2')).toEqual({ entregaron: 1, de: 1, promedio: null })
  })
})
