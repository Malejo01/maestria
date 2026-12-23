import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ viewer: { actual: { id: 'doc-1' } as { id: string } | null }, disponible: vi.fn(), sugerir: vi.fn(), quitar: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => m.viewer.actual }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/cursos-institucion-server', () => ({ sugerenciaDisponible: m.disponible, sugerirAlCurso: m.sugerir, quitarSugerencia: m.quitar }))

import { DELETE, PUT } from './route'

const put = (id: string, cuerpo: unknown) => PUT(new Request('http://x', { method: 'PUT', body: JSON.stringify(cuerpo) }), { params: Promise.resolve({ id }) })
const del = (id: string) => DELETE(new Request('http://x', { method: 'DELETE' }), { params: Promise.resolve({ id }) })
const SUGERENCIA = { temas: ['Límites', 'Derivadas'], hasta: '2026-12-27T15:00:00.000Z' }

beforeEach(() => {
  vi.clearAllMocks()
  m.viewer.actual = { id: 'doc-1' }
  m.disponible.mockResolvedValue(true)
  m.sugerir.mockResolvedValue({ ok: true, sugerencia: SUGERENCIA })
  m.quitar.mockResolvedValue(true)
})

describe('PUT /api/teacher/institucion/cursos/[id]/sugerencia (CI3)', () => {
  it('la docente del curso: 200 con la sugerencia y siempre con SU id', async () => {
    const r = await put('4', { temas: ['t1', 't2'] })
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ sugerencia: SUGERENCIA })
    expect(m.sugerir).toHaveBeenCalledWith('doc-1', 4, ['t1', 't2'])
  })
  it('las llaves o la 077 apagadas: 404 sin tocar nada', async () => {
    m.disponible.mockResolvedValue(false)
    const r = await put('4', { temas: ['t1'] })
    expect(r.status).toBe(404)
    expect(await r.text()).toBe('')
    expect(m.sugerir).not.toHaveBeenCalled()
  })
  it('sin docente (invitado o alumna): 401', async () => {
    m.viewer.actual = null
    expect((await put('4', { temas: ['t1'] })).status).toBe(401)
    expect((await del('4')).status).toBe(401)
    expect(m.sugerir).not.toHaveBeenCalled()
  })
  it('otra docente, curso cerrado o inexistente: el mismo 404 vacío', async () => {
    m.sugerir.mockResolvedValue({ ok: false, motivo: 'no_encontrado' })
    const r = await put('4', { temas: ['t1'] })
    expect(r.status).toBe(404)
    expect(await r.text()).toBe('')
  })
  it('un id fuera del temario: 400', async () => {
    m.sugerir.mockResolvedValue({ ok: false, motivo: 'temas_invalidos' })
    expect((await put('4', { temas: ['nope'] })).status).toBe(400)
  })
  it.each([[{ temas: [] }], [{ temas: ['a', 'b', 'c', 'd'] }], [{}], [{ temas: 'a' }], [{ temas: [1] }], [{ temas: [''] }], [{ temas: ['a'], nombres: ['x'] }], [{ temas: ['a'], extra: 1 }]])('Zod · %j: 400 sin consultar', async (c) => {
    expect((await put('4', c)).status).toBe(400)
    expect(m.sugerir).not.toHaveBeenCalled()
  })
  it('los nombres no se aceptan del cliente: el cuerpo es strict', async () => {
    expect((await put('4', { temas: ['t1'], temasConNombre: [{ id: 't1', nombre: 'Inventado' }] })).status).toBe(400)
  })
  it.each(['abc', '0', '-1', '1.5', '3000000000'])('un id que no existe (%s): 404', async (id) => {
    expect((await put(id, { temas: ['t1'] })).status).toBe(404)
    expect(m.sugerir).not.toHaveBeenCalled()
  })
  it('si la base falla: 500 sin detalles', async () => {
    m.sugerir.mockRejectedValue(new Error('boom'))
    const r = await put('4', { temas: ['t1'] })
    expect(r.status).toBe(500)
    expect(JSON.stringify(await r.json())).not.toContain('boom')
  })
})

describe('DELETE /api/teacher/institucion/cursos/[id]/sugerencia (CI3)', () => {
  it('«Quitar»: ok, con el id de la docente', async () => {
    expect(await (await del('4')).json()).toEqual({ ok: true })
    expect(m.quitar).toHaveBeenCalledWith('doc-1', 4)
  })
  it('curso ajeno o cerrado: 404 vacío', async () => {
    m.quitar.mockResolvedValue(false)
    const r = await del('4')
    expect(r.status).toBe(404)
    expect(await r.text()).toBe('')
  })
  it('apagado: 404 sin tocar nada', async () => {
    m.disponible.mockResolvedValue(false)
    expect((await del('4')).status).toBe(404)
    expect(m.quitar).not.toHaveBeenCalled()
  })
})
