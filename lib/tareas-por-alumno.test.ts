import { describe, expect, it } from 'vitest'
import { cantidadDeDestinatarios, type DestinatarioDeAsignacion } from '@/lib/destinatario'
import { contarTareasPorAlumno, entregasPorTarea } from '@/lib/tareas-por-alumno'

const miembros = [
  { classroomId: 1, userId: 'ana' },
  { classroomId: 1, userId: 'bruno' },
  { classroomId: 1, userId: 'carla' },
]

describe('EQB4.1 · entregasPorTarea', () => {
  const grupo = { soloUserId: null, soloInvitacionId: null }
  it('cada tarea dice cuántos de a cuántos entregaron, sobre quienes la tenían asignada', () => {
    const tareas = [
      { id: 1, titulo: 'Tarea 1', classroomId: 1, destinatario: grupo },
      { id: 2, titulo: 'Tarea 2', classroomId: 1, destinatario: { soloUserId: 'bruno', soloInvitacionId: null } },
    ]
    const entregas = [
      { assignmentId: 1, userId: 'ana' },
      { assignmentId: 1, userId: 'ana' },
      { assignmentId: 1, userId: 'bruno' },
      { assignmentId: 2, userId: 'bruno' },
    ]
    expect(entregasPorTarea({ tareas, miembros, entregas })).toEqual([
      { id: 1, titulo: 'Tarea 1', entregaron: 2, de: 3, grupoId: 1 },
      { id: 2, titulo: 'Tarea 2', entregaron: 1, de: 1, grupoId: 1 },
    ])
  })

  it('EQB9.5b · pasa `cerrada` tal como lo calculó el servidor', () => {
    const tareas = [
      { id: 1, titulo: 'T1', classroomId: 1, destinatario: grupo, cerrada: true },
      { id: 2, titulo: 'T2', classroomId: 1, destinatario: grupo, cerrada: false },
    ]
    const entregas = [{ assignmentId: 1, userId: 'ana' }, { assignmentId: 2, userId: 'ana' }]
    expect(entregasPorTarea({ tareas, miembros, entregas }).map((t) => t.cerrada)).toEqual([true, false])
  })

  it('una tarea sin entregas no aparece, y las entregas de quien ya no está en el grupo no cuentan', () => {
    const tareas = [
      { id: 1, titulo: 'Tarea 1', classroomId: 1, destinatario: grupo },
      { id: 2, titulo: 'Tarea 2', classroomId: 1, destinatario: grupo },
    ]
    const entregas = [{ assignmentId: 1, userId: 'ex-alumno' }]
    expect(entregasPorTarea({ tareas, miembros, entregas })).toEqual([])
  })
})

describe('CE1 · contarTareasPorAlumno', () => {
  it('una tarea asignada a un alumno: solo cuenta para él', () => {
    const tareas = [{ id: 10, classroomId: 1, destinatario: { soloUserId: 'bruno', soloInvitacionId: null } }]
    const r = contarTareasPorAlumno({ tareas, miembros, entregas: [{ assignmentId: 10, userId: 'bruno' }] })
    expect(r.get('bruno')).toEqual({ asignadas: 1, entregadas: 1 })
    expect(r.get('carla')).toBeUndefined()
    expect(r.get('ana')).toBeUndefined()
  })

  it('una tarea para varios: solo los de la lista', () => {
    const tareas = [{ id: 11, classroomId: 1, destinatario: { soloUserId: null, soloInvitacionId: null, paraVarios: true, lista: { userIds: ['ana', 'carla'], invitacionIds: [] } } }]
    const r = contarTareasPorAlumno({ tareas, miembros, entregas: [] })
    expect(r.get('ana')).toEqual({ asignadas: 1, entregadas: 0 })
    expect(r.get('bruno')).toBeUndefined()
  })

  it('una tarea al grupo: cuenta para todos, y las entregas repetidas valen una', () => {
    const tareas = [
      { id: 20, classroomId: 1, destinatario: { soloUserId: null, soloInvitacionId: null } },
      { id: 21, classroomId: 1, destinatario: { soloUserId: 'bruno', soloInvitacionId: null } },
    ]
    const entregas = [
      { assignmentId: 20, userId: 'carla' },
      { assignmentId: 20, userId: 'carla' },
      { assignmentId: 21, userId: 'bruno' },
    ]
    const r = contarTareasPorAlumno({ tareas, miembros, entregas })
    expect(r.get('carla')).toEqual({ asignadas: 1, entregadas: 1 })
    expect(r.get('ana')).toEqual({ asignadas: 1, entregadas: 0 })
    expect(r.get('bruno')).toEqual({ asignadas: 2, entregadas: 1 })
  })

  it('no cuenta tareas de otro grupo', () => {
    const tareas = [{ id: 30, classroomId: 2, destinatario: { soloUserId: null, soloInvitacionId: null } }]
    expect(contarTareasPorAlumno({ tareas, miembros, entregas: [] }).size).toBe(0)
  })
})

describe('entregasPorTarea · EQB39.1: las invitaciones sin usar son destinatarias, como en la hoja del grupo', () => {
  const miembros = [{ classroomId: 1, userId: 'ana' }, { classroomId: 1, userId: 'beto' }]
  const invitados = [{ classroomId: 1, id: 9 }, { classroomId: 2, id: 10 }]
  const entregas = [{ assignmentId: 1, userId: 'ana' }, { assignmentId: 2, userId: 'ana' }]
  const de = (destinatario: DestinatarioDeAsignacion, id = 1) => entregasPorTarea({ tareas: [{ id, classroomId: 1, titulo: 'T', destinatario }], miembros, entregas, invitados })[0].de

  it('del grupo: los miembros más las invitaciones de ese grupo', () => {
    expect(de({ soloUserId: null, soloInvitacionId: null })).toBe(3)
  })

  it('de varios: sólo las invitaciones de su lista', () => {
    expect(de({ soloUserId: null, soloInvitacionId: null, lista: { userIds: ['ana'], invitacionIds: [9] } }, 2)).toBe(2)
    expect(de({ soloUserId: null, soloInvitacionId: null, lista: { userIds: ['ana'], invitacionIds: [] } }, 2)).toBe(1)
  })
})

describe('entregasPorTarea · EQB40.2: en una tarea para elegidos, N es el del informe del grupo', () => {
  it('cuenta todas las invitaciones de la lista, también la que tiene el nombre de un miembro (no figura «sin usar»)', () => {
    const miembros = [{ classroomId: 1, userId: 'ana' }]
    const destinatario = { soloUserId: null, soloInvitacionId: null, paraVarios: true, lista: { userIds: ['ana', 'se-fue'], invitacionIds: [9, 11] } }
    const [t] = entregasPorTarea({ tareas: [{ id: 1, classroomId: 1, titulo: 'T', destinatario }], miembros, entregas: [{ assignmentId: 1, userId: 'ana' }], invitados: [{ classroomId: 1, id: 9 }] })
    expect(t.de).toBe(cantidadDeDestinatarios(destinatario, ['ana']))
    expect(t.de).toBe(3)
  })
})

// Unión de EQB40.2 (N de la lista de elegidos) y EQC8.2 (quien llegó después del vencimiento no va en «de N»).
describe('entregasPorTarea · elegidos y llegados tarde a la vez', () => {
  it('cuenta toda la lista menos los que llegaron después del vencimiento', () => {
    const [fila] = entregasPorTarea({
      tareas: [{ id: 1, classroomId: 4, titulo: 't', venceEl: '2026-06-10T00:00:00Z', destinatario: { soloUserId: null, soloInvitacionId: null, lista: { userIds: ['ana', 'beto', 'caro'], invitacionIds: [8, 9] } } }],
      miembros: [
        { classroomId: 4, userId: 'ana', entro: '2026-06-01T00:00:00Z' },
        { classroomId: 4, userId: 'beto', entro: '2026-06-01T00:00:00Z' },
        { classroomId: 4, userId: 'caro', entro: '2026-06-20T00:00:00Z' },
      ],
      entregas: [{ assignmentId: 1, userId: 'ana' }],
      // La 9 se sumó tarde; la 8 no figura «sin usar» y cuenta igual.
      invitados: [{ classroomId: 4, id: 9, creadaEl: '2026-06-20T00:00:00Z' }],
    })
    expect(fila).toMatchObject({ entregaron: 1, de: 3 })
  })
})
