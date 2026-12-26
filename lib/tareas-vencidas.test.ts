import { describe, expect, it } from 'vitest'
import { destinatarioDeFila } from './destinatario'
import { entroDespuesDelVencimiento, vencidasSinEntregar } from './tareas-por-alumno'

/** EQC8.2 · De las tareas que ya cerraron, cuántos de los que las tenían no las entregaron. */
const DEL_GRUPO = destinatarioDeFila({})
const tarea = (id: number, destinatario = DEL_GRUPO) => ({ id, classroomId: 4, titulo: `T${id}`, venceEl: '2026-12-07T23:00:00.000Z', destinatario })
const miembro = (userId: string, entro: string | null = '2026-11-01T00:00:00.000Z', classroomId = 4) => ({ classroomId, userId, entro })

describe('vencidasSinEntregar', () => {
  it('cuenta a quien no entregó; no al que entró después del vencimiento ni al de otro grupo', () => {
    const r = vencidasSinEntregar({
      tareas: [tarea(1)],
      miembros: [miembro('ana'), miembro('beto'), miembro('caro', '2026-12-08T10:00:00.000Z'), miembro('dani', null), miembro('eva', '2026-11-01T00:00:00.000Z', 9)],
      entregas: [{ assignmentId: 1, userId: 'ana' }],
    })
    expect(r).toEqual([{ id: 1, grupoId: 4, titulo: 'T1', venceEl: '2026-12-07T23:00:00.000Z', faltan: 2 }])
  })

  it('con todo entregado no queda nada', () => {
    expect(vencidasSinEntregar({ tareas: [tarea(1)], miembros: [miembro('ana')], entregas: [{ assignmentId: 1, userId: 'ana' }] })).toEqual([])
  })

  it('los invitados que no entraron cuentan, salvo los sumados después del vencimiento; en una tarea para algunos, solo los suyos', () => {
    const invitados = [
      { classroomId: 4, id: 1, creadaEl: '2026-11-01T00:00:00.000Z' },
      { classroomId: 4, id: 2, creadaEl: '2026-12-09T00:00:00.000Z' },
      { classroomId: 4, id: 3 },
    ]
    expect(vencidasSinEntregar({ tareas: [tarea(1)], miembros: [], entregas: [], invitados })[0].faltan).toBe(2)
    const paraUno = destinatarioDeFila({ solo_user_id: 'ana' })
    expect(vencidasSinEntregar({ tareas: [tarea(1, paraUno)], miembros: [miembro('ana'), miembro('beto')], entregas: [], invitados })[0].faltan).toBe(1)
  })
})

describe('entroDespuesDelVencimiento', () => {
  it('la misma regla para la fila y para «Quién falta»', () => {
    const vence = '2026-12-07T23:00:00.000Z'
    expect(entroDespuesDelVencimiento('2026-12-08T00:00:00.000Z', vence)).toBe(true)
    expect(entroDespuesDelVencimiento(new Date('2026-12-08T00:00:00.000Z'), new Date(vence))).toBe(true)
    expect(entroDespuesDelVencimiento('2026-12-01T00:00:00.000Z', vence)).toBe(false)
    expect(entroDespuesDelVencimiento(null, vence)).toBe(false)
    expect(entroDespuesDelVencimiento('2026-12-08T00:00:00.000Z', null)).toBe(false)
  })
})
