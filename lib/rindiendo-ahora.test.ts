import { describe, expect, it } from 'vitest'
import { resumirRindiendo, type LatidoReciente } from './rindiendo-ahora'

const AHORA = new Date('2026-12-09T15:00:00Z').getTime()
const hace = (seg: number) => new Date(AHORA - seg * 1000).toISOString()
const latido = (userId: string, assignmentId: number, seg: number, classroomId = 4): LatidoReciente => ({ classroomId, assignmentId, userId, ultimaActividad: hace(seg) })

describe('resumirRindiendo (LS5)', () => {
  it('sin latidos: nada', () => {
    expect(resumirRindiendo([], AHORA)).toBeNull()
  })

  it('un alumno con latido reciente: 1 y el enlace a la tarea', () => {
    expect(resumirRindiendo([latido('ana', 9, 30)], AHORA)).toEqual({ alumnos: 1, href: '/teacher/grupos/4?pesta%C3%B1a=tareas&tarea=9' })
  })

  it('un latido de hace más de 2 minutos ya no cuenta (mismo criterio que AO7)', () => {
    expect(resumirRindiendo([latido('ana', 9, 121)], AHORA)).toBeNull()
    expect(resumirRindiendo([latido('ana', 9, 120)], AHORA)?.alumnos).toBe(1)
  })

  it('el mismo alumno en dos tareas cuenta una vez', () => {
    expect(resumirRindiendo([latido('ana', 9, 10), latido('ana', 10, 5)], AHORA)?.alumnos).toBe(1)
  })

  it('lleva a la tarea con más alumnos; a igualdad, a la del latido más reciente', () => {
    const r = resumirRindiendo([latido('ana', 9, 50, 4), latido('luis', 9, 40, 4), latido('eva', 12, 5, 7)], AHORA)
    expect(r).toEqual({ alumnos: 3, href: '/teacher/grupos/4?pesta%C3%B1a=tareas&tarea=9' })
    const empate = resumirRindiendo([latido('ana', 9, 50, 4), latido('eva', 12, 5, 7)], AHORA)
    expect(empate?.href).toBe('/teacher/grupos/7?pesta%C3%B1a=tareas&tarea=12')
  })
})
