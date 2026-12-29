import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L51 (C617) · «El curso del instituto queda» se decide por el curso abierto sobre el programa de la materia, no por el plan. */
const m = vi.hoisted(() => ({ sql: vi.fn(), disponibles: vi.fn(), cursos: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: m.disponibles, cursosDeLaDocente: m.cursos }))

import { contenidoDeLaMateria } from './contenido-de-la-materia-server'

const fila = { tareas: 2, grupos: 1, alumnos: 6, modalidad: 'curso' }

beforeEach(() => {
  vi.clearAllMocks()
  m.sql.mockResolvedValue([{ ...fila, programa_id: 5 }])
  m.disponibles.mockResolvedValue(true)
  m.cursos.mockResolvedValue([{ id: 1, programaId: 5 }])
})

describe('contenidoDeLaMateria · de un curso', () => {
  it('con un curso abierto sobre su programa, lo dice', async () => {
    expect(await contenidoDeLaMateria(7, 'doc')).toEqual({ ...fila, deCurso: true })
    expect(m.cursos).toHaveBeenCalledWith('doc')
  })
  it('si el curso es de otro programa, no', async () => {
    m.cursos.mockResolvedValue([{ id: 1, programaId: 9 }])
    expect(await contenidoDeLaMateria(7, 'doc')).toEqual(fila)
  })
  it('una materia sin programa compartido no consulta los cursos', async () => {
    m.sql.mockResolvedValue([{ ...fila, programa_id: null }])
    expect(await contenidoDeLaMateria(7, 'doc')).toEqual(fila)
    expect(m.disponibles).not.toHaveBeenCalled()
  })
  it('si la lectura de los cursos falla, las cuentas salen igual', async () => {
    m.cursos.mockRejectedValue(new Error('x'))
    expect(await contenidoDeLaMateria(7, 'doc')).toEqual(fila)
  })
})
