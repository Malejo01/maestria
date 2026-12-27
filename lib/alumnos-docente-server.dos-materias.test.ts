import { beforeEach, describe, expect, it, vi } from 'vitest'

/** EQC8.4 · Una alumna en dos materias de la misma docente: cada cosa de la ficha va al grupo de SU materia. */
const m = vi.hoisted(() => ({ errores: [] as Record<string, unknown>[], pendientes: [] as Record<string, unknown>[] }))

const miembro = (grupoId: number, materiaId: number, materia: string) => ({
  user_id: 'ana', display_name: 'Ana', contexto: null, joined_at: '2026-11-01T10:00:00Z', grupo_id: grupoId, grupo_nombre: 'G',
  materia_id: materiaId, subject_name: materia, is_guest: true, ejemplo: false,
})

vi.mock('@/lib/db', () => ({
  sql: async (strings: TemplateStringsArray) => {
    const texto = strings.join('?')
    if (texto.includes('u.is_guest')) return [miembro(3, 9, 'Matemática'), miembro(4, 10, 'Física')]
    if (texto.includes('FROM student_misconceptions')) return m.errores
    if (texto.includes('AND NOT EXISTS (SELECT 1 FROM quiz_attempts')) return m.pendientes
    return []
  },
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { leerFichaAlumno } from './alumnos-docente-server'

const error = (id: number, subject: string) => ({ id, subject, topic_name: 'Vectores', misconception_type: '', created_at: '2026-12-01T10:00:00Z' })

beforeEach(() => {
  m.errores = [error(1, 'Matemática'), error(2, 'física '), error(3, 'Química')]
  m.pendientes = [{ id: 5, title: 'Tarea de Física', due_at: null, join_code: 'FIS', classroom_id: 4 }]
})

describe('EQC8.4 · ficha con dos materias', () => {
  it('cada error lleva el grupo de su materia; sin grupo activo, ninguno', async () => {
    const ficha = await leerFichaAlumno('docente', 'ana')
    expect(ficha?.errores.map((e) => [e.id, e.materia, e.grupoId])).toEqual([
      [1, 'Matemática', 3],
      [2, 'física ', 4],
      [3, 'Química', null],
    ])
  })

  it('la tarea pendiente dice de qué grupo es, y la ficha, todos sus grupos', async () => {
    const ficha = await leerFichaAlumno('docente', 'ana')
    expect(ficha?.tareaPendiente?.classroomId).toBe(4)
    expect(ficha?.grupos).toEqual([3, 4])
  })
})
