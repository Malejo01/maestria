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

describe('EQD7.2 (revisión) · como la tarjeta del curso', () => {
  const contar = (asignaciones: ReturnType<typeof asignacion>[], extra: Record<string, unknown> = {}) =>
    entregasPorCurso({ asignaciones, miembros, notas: [], invitados: [], ...extra }, 'docente')

  it('por corregir: la suma de los miembros activos; en un diagnóstico no', () => {
    const notas = [{ assignmentId: 10, userId: 'ana', mejor: 8, porCorregir: 2 }, { assignmentId: 10, userId: 'baja', mejor: null, porCorregir: 5 }, { assignmentId: 11, userId: 'dani', mejor: 8, porCorregir: 1 }]
    const r = contar([asignacion(10, 1), asignacion(11, 2, { diagnostico: true })], { notas })
    expect(r.get('9|1')!.porCorregir).toBe(2)
    expect(r.get('9|2')!.porCorregir).toBeUndefined()
  })

  it('sin destinatarios dice por qué, no «0 de 0» ni «0 de 1»', () => {
    const uno = contar([asignacion(10, 1, { destinatario: { soloUserId: 'baja', soloInvitacionId: null } })])
    expect(uno.get('9|1')!.sinDestinatarios).toBe('elAlumnoNoEsta')
    expect(contar([asignacion(10, 3)]).get('9|3')!.sinDestinatarios).toBe('nadie')
    const varios = contar([asignacion(10, 1, { destinatario: { soloUserId: null, soloInvitacionId: null, lista: { userIds: ['x', 'y'], invitacionIds: [] } } })])
    expect(varios.get('9|1')!.sinDestinatarios).toBe('losAlumnosNoEstan')
  })

  it('si todos llegaron después del cierre no hay cuenta que mostrar', () => {
    const r = contar([asignacion(10, 2, { venceEl: '2026-11-01T00:00:00Z' })])
    expect(r.get('9|2')).toMatchObject({ entregaron: 0, de: 0 })
    expect(r.get('9|2')!.sinDestinatarios).toBeUndefined()
  })
})
