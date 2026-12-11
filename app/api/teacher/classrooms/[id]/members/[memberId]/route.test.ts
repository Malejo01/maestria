import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS302 · DELETE de un alumno del grupo: sin docente 403; ids inválidos 400; un grupo ajeno
 * da la misma 404 que uno que no existe y no escribe; el alumno de otro grupo da 404 sin cambios.
 */
const m = vi.hoisted(() => ({
  docente: { id: 'docente-1', email: 'd@x.invalid' } as { id: string; email: string } | null,
  aula: { id: 5 } as { id: number } | null,
  filasActualizadas: [{ id: 9 }] as unknown[],
  consultas: [] as { texto: string; valores: unknown[] }[],
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => m.docente) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/classrooms-server', () => ({ getOwnedClassroom: vi.fn(async () => m.aula) }))
vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    m.consultas.push({ texto: partes.join('?'), valores })
    return m.filasActualizadas
  }),
}))

import { DELETE } from './route'

const quitar = (id: string, memberId: string) =>
  DELETE(new Request('http://x.test/api', { method: 'DELETE' }), { params: Promise.resolve({ id, memberId }) })

beforeEach(() => {
  m.docente = { id: 'docente-1', email: 'd@x.invalid' }
  m.aula = { id: 5 }
  m.filasActualizadas = [{ id: 9 }]
  m.consultas = []
})

describe('DELETE /api/teacher/classrooms/[id]/members/[memberId]', () => {
  it('sin docente: 403 y no escribe', async () => {
    m.docente = null
    expect((await quitar('5', '9')).status).toBe(403)
    expect(m.consultas).toHaveLength(0)
  })

  it.each([
    ['grupo no numérico', 'abc', '9'],
    ['grupo cero', '0', '9'],
    ['miembro negativo', '5', '-1'],
    ['miembro no numérico', '5', 'x'],
  ])('%s: 400 y no escribe', async (_n, id, memberId) => {
    expect((await quitar(id, memberId)).status).toBe(400)
    expect(m.consultas).toHaveLength(0)
  })

  it('grupo ajeno: misma 404 que el que no existe, sin escribir', async () => {
    m.aula = null
    const res = await quitar('5', '9')
    expect(res.status).toBe(404)
    expect((await res.json()).error).toBe('Aula no encontrada')
    expect(m.consultas).toHaveLength(0)
  })

  it('miembro de otro grupo: 404 (el UPDATE no encuentra fila)', async () => {
    m.filasActualizadas = []
    const res = await quitar('5', '9')
    expect(res.status).toBe(404)
    expect((await res.json()).error).toBe('El alumno no pertenece a esta aula')
  })

  it('camino feliz: baja suave acotada al grupo', async () => {
    const res = await quitar('5', '9')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ success: true })
    expect(m.consultas).toHaveLength(1)
    expect(m.consultas[0].texto).toMatch(/SET status = 'removed'/)
    expect(m.consultas[0].texto).not.toMatch(/DELETE FROM/)
    expect(m.consultas[0].valores).toEqual([9, 5])
  })
})
