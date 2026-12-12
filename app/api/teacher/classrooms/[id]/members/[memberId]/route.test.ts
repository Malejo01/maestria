import { ERRORES_API } from '@/lib/textos'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS302 · DELETE de un alumno del grupo: sin docente 403; ids inválidos 400; un grupo ajeno
 * da la misma 404 que uno que no existe y no escribe; el alumno de otro grupo da 404 sin cambios.
 */
const m = vi.hoisted(() => ({
  docente: { id: 'docente-1', email: 'd@x.invalid' } as { id: string; email: string } | null,
  aula: { id: 5 } as { id: number } | null,
  filasActualizadas: [{ id: 9, user_id: 'alumno-1' }] as unknown[],
  fallaInformes: false,
  consultas: [] as { texto: string; valores: unknown[] }[],
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => m.docente) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/classrooms-server', () => ({ getOwnedClassroom: vi.fn(async () => m.aula) }))
vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = partes.join('?')
    m.consultas.push({ texto, valores })
    if (m.fallaInformes && texto.includes('informes_compartidos')) throw new Error('caída')
    return texto.includes('informes_compartidos') ? [] : m.filasActualizadas
  }),
}))

import { DELETE } from './route'

const quitar = (id: string, memberId: string) =>
  DELETE(new Request('http://x.test/api', { method: 'DELETE' }), { params: Promise.resolve({ id, memberId }) })

beforeEach(() => {
  m.docente = { id: 'docente-1', email: 'd@x.invalid' }
  m.aula = { id: 5 }
  m.filasActualizadas = [{ id: 9, user_id: 'alumno-1' }]
  m.fallaInformes = false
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
    expect((await res.json()).error).toBe('Grupo no encontrado')
    expect(m.consultas).toHaveLength(0)
  })

  it('miembro de otro grupo: 404 (el UPDATE no encuentra fila)', async () => {
    m.filasActualizadas = []
    const res = await quitar('5', '9')
    expect(res.status).toBe(404)
    expect((await res.json()).error).toBe(ERRORES_API.eseAlumnoNoEstaEnEste)
  })

  it('camino feliz: baja suave acotada al grupo', async () => {
    const res = await quitar('5', '9')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ success: true })
    expect(m.consultas).toHaveLength(2)
    expect(m.consultas[0].texto).toMatch(/SET status = 'removed'/)
    expect(m.consultas[0].texto).not.toMatch(/DELETE FROM/)
    expect(m.consultas[0].valores).toEqual([9, 5])
  })

  it('LS328b: después de quitar, revoca los informes de la familia de esa docente si no le queda otro grupo', async () => {
    await quitar('5', '9')
    expect(m.consultas[1].texto).toMatch(/UPDATE informes_compartidos/)
    expect(m.consultas[1].texto).toMatch(/NOT EXISTS/)
    expect(m.consultas[1].valores.slice(0, 2)).toEqual(['docente-1', 'alumno-1'])
  })

  it('LS328b: si falla la revocación, el quitar responde igual (200)', async () => {
    m.fallaInformes = true
    const res = await quitar('5', '9')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ success: true })
  })

  it('LS328b: el miembro de otro grupo (404) no toca los informes', async () => {
    m.filasActualizadas = []
    await quitar('5', '9')
    expect(m.consultas).toHaveLength(1)
  })
})
