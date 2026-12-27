import { describe, expect, it } from 'vitest'
import { faltanPorTarea } from '@/lib/quien-falta-grupo'

const miembros = [
  { userId: 'ana', nombre: 'Ana' },
  { userId: 'bruno', nombre: 'Bruno' },
  { userId: 'carla', nombre: 'Carla' },
]
const grupo = { soloUserId: null, soloInvitacionId: null }

describe('CE5 · faltanPorTarea', () => {
  it('tarea del grupo: faltan los que no entregaron, más los invitados que no entraron', () => {
    const r = faltanPorTarea({
      tareas: [{ id: 1, destinatario: grupo }],
      miembros,
      entregas: [{ assignmentId: 1, userId: 'carla' }],
      invitados: [{ id: 9, nombre: 'Dani' }],
    })
    expect(r).toEqual([{ tareaId: 1, faltan: ['Ana', 'Bruno', 'Dani'], total: 3 }])
  })

  it('tarea de un alumno: solo él puede faltar', () => {
    const r = faltanPorTarea({ tareas: [{ id: 2, destinatario: { soloUserId: 'bruno', soloInvitacionId: null } }], miembros, entregas: [], invitados: [{ id: 9, nombre: 'Dani' }] })
    expect(r).toEqual([{ tareaId: 2, faltan: ['Bruno'], total: 1 }])
  })

  it('tarea para varios: los de la lista (y sus invitaciones)', () => {
    const destinatario = { ...grupo, paraVarios: true, lista: { userIds: ['ana'], invitacionIds: [9] } }
    const r = faltanPorTarea({ tareas: [{ id: 3, destinatario }], miembros, entregas: [], invitados: [{ id: 9, nombre: 'Dani' }, { id: 10, nombre: 'Eva' }] })
    expect(r).toEqual([{ tareaId: 3, faltan: ['Ana', 'Dani'], total: 2 }])
  })

  it('si todos entregaron, la lista queda vacía', () => {
    const r = faltanPorTarea({ tareas: [{ id: 1, destinatario: grupo }], miembros, entregas: miembros.map((m) => ({ assignmentId: 1, userId: m.userId })), invitados: [] })
    expect(r).toEqual([{ tareaId: 1, faltan: [], total: 0 }])
  })
})

describe('EQC8.2 · los nombres a la vista y la cuenta de la fila', () => {
  it('quien entró (o fue sumado) después del vencimiento no entra en los nombres de arriba', () => {
    const vence = '2026-12-07T23:00:00.000Z'
    const antes = '2026-12-01T00:00:00.000Z'
    const despues = '2026-12-08T00:00:00.000Z'
    const r = faltanPorTarea({
      tareas: [{ id: 1, destinatario: grupo, venceEl: vence }],
      miembros: [{ userId: 'ana', nombre: 'Ana', entro: antes }, { userId: 'bruno', nombre: 'Bruno', entro: despues }],
      entregas: [],
      invitados: [{ id: 9, nombre: 'Dani', creadaEl: despues }],
    })
    expect(r).toEqual([{ tareaId: 1, faltan: ['Ana'], total: 1 }])
  })
})
