import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L51 (C614) · El cierre dice de qué materia es el grupo de tareas en el que siguen los alumnos. Datos ficticios. */
const m = vi.hoisted(() => ({ sql: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDeLaDocente: async () => [{ id: 1, programaId: 5 }] }))
vi.mock('@/lib/plan-del-curso-server', () => ({ cursosSinPlan: async () => ({ materias: [2, 3], grupos: [20, 21] }) }))
vi.mock('@/lib/alumnos-docente-server', () => ({
  lugaresDelDocente: async (_id: string, sin: readonly number[]) => ({ total: sin.length ? 0 : 6, porTipo: { particulares: 0, cursos: [] }, porGrupo: new Map() }),
}))
vi.mock('@/lib/planes-server', () => ({ resumenDelPlan: async () => ({ estado: 'exento', cupo: null }) }))

import { alCerrarElCurso } from './cierre-de-curso-en-el-plan-server'

beforeEach(() => vi.clearAllMocks())

describe('alCerrarElCurso · la materia', () => {
  it('devuelve el nombre de la materia del grupo, una sola vez', async () => {
    m.sql.mockResolvedValue([{ grupo_id: 20, materia: 'Didáctica eqa' }, { grupo_id: 21, materia: 'Didáctica eqa' }])
    expect(await alCerrarElCurso('doc', null, 1)).toMatchObject({ pasan: 6, materia: 'Didáctica eqa' })
  })
  it('con dos materias del mismo programa, las dos', async () => {
    m.sql.mockResolvedValue([{ grupo_id: 20, materia: 'A eqa' }, { grupo_id: 21, materia: 'B eqa' }])
    expect((await alCerrarElCurso('doc', null, 1))?.materia).toBe('A eqa y B eqa')
  })
})
