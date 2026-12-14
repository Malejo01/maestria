import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * AK · La ficha del alumno muestra también el diagnóstico de todo el grupo
 * (sin destinatario) si el alumno lo rindió; uno que no rindió no aparece, y el
 * individual de otro alumno tampoco.
 */
const m = vi.hoisted(() => ({ intentos: [] as unknown[] }))

vi.mock('@/lib/db', () => ({
  sql: (strings: TemplateStringsArray) => {
    const t = strings.join('?').replace(/\s+/g, ' ')
    if (t.includes('FROM diagnosticos d')) {
      return Promise.resolve([
        { id: 1, modo: 'integral', created_at: '2026-11-20T10:00:00Z', user_id: null, invitation_id: null },
        { id: 2, modo: 'integral', created_at: '2026-11-21T10:00:00Z', user_id: 'otro', invitation_id: null },
      ])
    }
    if (t.includes('FROM teacher_quizzes q')) {
      return Promise.resolve([
        { id: 10, title: 'Grupal', unidad_id: null, questions: [], selected_topics: [], diagnostico_id: 1, assignment_id: 100 },
        { id: 20, title: 'De otro', unidad_id: null, questions: [], selected_topics: [], diagnostico_id: 2, assignment_id: 200 },
      ])
    }
    if (t.includes('FROM quiz_attempts')) return Promise.resolve(m.intentos)
    return Promise.resolve([])
  },
}))
const { leerMiembros } = vi.hoisted(() => ({ leerMiembros: vi.fn().mockResolvedValue([]) }))
vi.mock('@/lib/alumnos-docente-server', () => ({ leerMiembros, leerInvitaciones: vi.fn().mockResolvedValue([]) }))
vi.mock('@/lib/destinatario-server', () => ({ destinatarioDisponible: vi.fn().mockResolvedValue(true) }))

import { leerResultados } from './diagnostico-resultados-server'

const GRUPO = { classroomId: 3, materia: 'Física', unidades: [] }

beforeEach(() => {
  m.intentos = []
})

describe('leerResultados: el diagnóstico del grupo en la ficha', () => {
  it('lo muestra si el alumno lo rindió', async () => {
    m.intentos = [{ id: 55, assignment_id: 100, completed_at: '2026-11-22T10:00:00Z' }]
    const salida = await leerResultados('doc', GRUPO, { userId: 'ana' })
    expect(salida.map((d) => d.id)).toEqual([1])
  })

  it('no lo muestra si el alumno no lo rindió, ni el individual de otro alumno', async () => {
    expect(await leerResultados('doc', GRUPO, { userId: 'ana' })).toEqual([])
    // LS315b: las membresías se piden de ese alumno, no de todos.
    expect(leerMiembros).toHaveBeenCalledWith('doc', null, 'ana')
  })
})
