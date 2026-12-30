import { describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ docente: null as null | { id: string }, codigos: vi.fn(async () => ({ codigos: ['ABC234'], grupos: [4], materias: [31] })) }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => m.docente) }))
vi.mock('@/lib/grupo-del-curso-server', () => ({ gruposDelCursoDeLaDocente: m.codigos }))

import { GET } from './route'

describe('GET /api/teacher/grupos-del-curso (L59 K9)', () => {
  it('sin docente, 403 y no se consulta nada', async () => {
    expect((await GET()).status).toBe(403)
    expect(m.codigos).not.toHaveBeenCalled()
  })

  it('devuelve lo que es de sus cursos', async () => {
    m.docente = { id: 'doc' }
    expect(await (await GET()).json()).toEqual({ codigos: ['ABC234'], grupos: [4], materias: [31] })
    expect(m.codigos).toHaveBeenCalledWith('doc')
  })
})
