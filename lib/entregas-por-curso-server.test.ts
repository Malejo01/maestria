import { beforeEach, describe, expect, it, vi } from 'vitest'

const consultas = vi.hoisted(() => ({ filas: [] as unknown[][], cuantas: 0 }))
vi.mock('@/lib/db', () => ({ sql: () => { consultas.cuantas++; return Promise.resolve(consultas.filas.shift() ?? []) } }))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: async (filas: unknown[]) => filas }))
vi.mock('@/lib/alumnos-docente-server', () => ({ invitadosSinEntrarPorGrupo: async () => new Map() }))

import { conEntregasPorCurso } from './entregas-por-curso-server'
import { mandadasDeFila, type MandadaA } from './tarea-docente'

const m = (classroomId: number): MandadaA => ({ classroomId, grupo: `G${classroomId}`, hasta: null, desde: null, alumnos: null })

describe('EQD7.2 · conEntregasPorCurso', () => {
  beforeEach(() => {
    consultas.filas = []
    consultas.cuantas = 0
  })

  it('sin ninguna tarea en dos cursos no lee nada', async () => {
    const mandadas = new Map([[9, [m(1)]], [8, [m(2)]]])
    expect(await conEntregasPorCurso('docente', mandadas)).toBe(mandadas)
    expect(consultas.cuantas).toBe(0)
  })

  it('tres lecturas para todas las tareas, y lo contado llega a la pantalla', async () => {
    consultas.filas = [
      [{ id: 10, classroom_id: 1, teacher_quiz_id: 9 }, { id: 11, classroom_id: 2, teacher_quiz_id: 9 }],
      [{ classroom_id: 1, user_id: 'ana', joined_at: null }, { classroom_id: 2, user_id: 'bruno', joined_at: null }],
      [{ assignment_id: 10, user_id: 'ana', mejor: '7.50' }],
    ]
    const salida = await conEntregasPorCurso('docente', new Map([[9, [m(1), m(2)]]]))
    expect(consultas.cuantas).toBe(3)
    expect(mandadasDeFila(salida.get(9))?.map((x) => x.entregas)).toEqual([{ entregaron: 1, de: 1, promedio: 7.5 }, { entregaron: 0, de: 1, promedio: null }])
  })
})
