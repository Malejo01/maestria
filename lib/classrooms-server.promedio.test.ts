import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * AK3 (QA) · `getClassroomMembers` (GET /api/teacher/classrooms/[id]/members)
 * no debe devolver un `average_score` que promedie TODOS los intentos del grupo
 * (tareas, práctica y diagnósticos juntos).
 */
const m = vi.hoisted(() => ({ textos: [] as string[] }))
vi.mock('@/lib/db', () => ({
  sql: (strings: TemplateStringsArray) => {
    m.textos.push(strings.join('?').replace(/\s+/g, ' '))
    return Promise.resolve([])
  },
}))

import { getClassroomMembers } from './classrooms-server'

beforeEach(() => { m.textos = [] })

describe('getClassroomMembers', () => {
  it('no promedia todos los intentos del grupo: AVG(a.score) sin filtrar por assignment_id mezcla poblaciones', async () => {
    await getClassroomMembers(1)
    const q = m.textos.join(' ')
    const promedia = /AVG\(\s*a\.score\s*\)/.test(q)
    const filtra = /assignment_id IS NOT NULL/.test(q)
    expect(promedia && !filtra, 'average_score mezcla tareas, práctica y diagnósticos').toBe(false)
  })
})
