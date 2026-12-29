import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ sql: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: (t: TemplateStringsArray, ...v: unknown[]) => m.sql(t.join('?'), v) }))
vi.mock('@/lib/destinatarios-server', () => ({
  conDestinatarios: async (f: Record<string, unknown>[]) => f.map((x) => (x.varios ? { ...x, para_varios: true, destinatarios: [] } : x)),
}))

import { vistaDelCurso } from './vista-del-curso-server'

const AHORA = new Date('2026-12-29T12:00:00Z')
const CURSOS = [{ id: 7, name: '3.º B', subject_name: 'Historia', docente: 'Prof. Ficticia' }, { id: 5, name: '2.º A', subject_name: 'Lengua', docente: 'Prof. Ficticia' }]
const tarea = (id: number, extra = {}) => ({ id, teacher_quiz_id: id + 100, opens_at: null, due_at: null, max_attempts: 1, created_at: '2026-12-01T00:00:00Z', title: `T${id}`, mode: 'mixto', question_count: 5, tipo: null, solo_user_id: null, solo_invitacion_id: null, ...extra })
let cursos: unknown[]
let tareas: unknown[]
beforeEach(() => {
  cursos = CURSOS
  tareas = []
  m.sql.mockReset().mockImplementation(async (t: string) => (t.includes('FROM classroom_assignments') ? tareas : cursos))
})

describe('EQE6.3 · el curso como lo ve quien recién entra', () => {
  it('las del grupo, con lo que se puede hacer primero; nunca las de una persona o de varias', async () => {
    tareas = [tarea(1, { due_at: '2026-12-20T00:00:00Z' }), tarea(2, { opens_at: '2027-01-05T00:00:00Z' }), tarea(3), tarea(4, { solo_user_id: 'ana' }), tarea(5, { solo_invitacion_id: '8' }), tarea(6, { varios: true })]
    const v = (await vistaDelCurso('profe', null, AHORA))!
    expect(v.curso.id).toBe(7)
    expect(v.tareas.map((t) => [t.id, t.state])).toEqual([[3, 'disponible'], [2, 'programada'], [1, 'vencida']])
    expect(v.tareas.every((t) => t.attemptsUsed === 0 && t.bestScore === null)).toBe(true)
  })

  it('las dos consultas llevan a la docente, y no se lee a ningún alumno', async () => {
    await vistaDelCurso('profe', 5, AHORA)
    expect(m.sql).toHaveBeenCalledTimes(2)
    for (const [texto, valores] of m.sql.mock.calls) {
      expect(texto).toMatch(/teacher_id = \?/)
      expect(valores).toContain('profe')
      expect(texto).not.toMatch(/classroom_members|quiz_attempts|INSERT|UPDATE|DELETE/)
    }
  })

  it('un curso ajeno, o ninguno, da null sin leer tareas', async () => {
    expect(await vistaDelCurso('profe', 99, AHORA)).toBeNull()
    cursos = []
    expect(await vistaDelCurso('profe', null, AHORA)).toBeNull()
    expect(m.sql).toHaveBeenCalledTimes(2)
  })
})
