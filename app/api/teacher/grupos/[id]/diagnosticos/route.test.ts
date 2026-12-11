import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS302b · el seguimiento de diagnósticos de un grupo: sin docente 403; id inválido 400; función sin migrar = disponible false; grupo ajeno = inexistente (404); camino feliz con el id de la docente. */
const m = vi.hoisted(() => ({
  docente: { id: 'docente-1' } as { id: string } | null,
  disponible: true,
  grupo: { classroomId: 5, materiaId: 3, etiqueta: 'Física', unidades: [] } as unknown,
  propio: vi.fn(),
  seguimiento: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => m.docente) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/diagnostico-server', () => ({ diagnosticoDisponible: vi.fn(async () => m.disponible) }))
vi.mock('@/lib/diagnostico-grupo-server', () => ({ grupoPropio: m.propio, leerSeguimientoDelGrupo: m.seguimiento }))

import { GET } from './route'

const pedir = (id: string) => GET(new Request('http://x.test/api'), { params: Promise.resolve({ id }) })

beforeEach(() => {
  m.docente = { id: 'docente-1' }
  m.disponible = true
  m.grupo = { classroomId: 5, materiaId: 3, etiqueta: 'Física', unidades: [] }
  m.propio.mockReset().mockImplementation(async () => m.grupo)
  m.seguimiento.mockReset().mockResolvedValue([{ id: 1 }])
})

describe('GET /api/teacher/grupos/[id]/diagnosticos', () => {
  it('sin docente: 403 y no lee', async () => {
    m.docente = null
    expect((await pedir('5')).status).toBe(403)
    expect(m.propio).not.toHaveBeenCalled()
  })
  it.each(['abc', '0', '-1', '1.5'])('id %s: 400', async (id) => {
    expect((await pedir(id)).status).toBe(400)
    expect(m.propio).not.toHaveBeenCalled()
  })
  it('sin la migración: disponible false y no lee', async () => {
    m.disponible = false
    expect(await (await pedir('5')).json()).toEqual({ disponible: false })
    expect(m.propio).not.toHaveBeenCalled()
  })
  it('grupo ajeno o inexistente: 404 y no lee el seguimiento', async () => {
    m.grupo = null
    expect((await pedir('5')).status).toBe(404)
    expect(m.seguimiento).not.toHaveBeenCalled()
  })
  it('camino feliz: el seguimiento del grupo de la docente', async () => {
    const cuerpo = await (await pedir('5')).json()
    expect(cuerpo).toMatchObject({ disponible: true, grupo: { classroomId: 5, materia: 'Física' }, diagnosticos: [{ id: 1 }] })
    expect(m.propio).toHaveBeenCalledWith('docente-1', 5)
  })
  it('falla la base: 500', async () => {
    m.seguimiento.mockRejectedValue(new Error('boom'))
    expect((await pedir('5')).status).toBe(500)
  })
})
