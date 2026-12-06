import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  getTeacherViewer: vi.fn(),
  leerGrupoParaImportar: vi.fn(),
  crearInvitaciones: vi.fn(),
  lugaresParaImportar: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: m.getTeacherViewer }))
vi.mock('@/lib/importar-alumnos-server', () => ({
  leerGrupoParaImportar: m.leerGrupoParaImportar,
  crearInvitaciones: m.crearInvitaciones,
}))
vi.mock('@/lib/planes-server', () => ({ lugaresParaImportar: m.lugaresParaImportar }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { GET, POST } from './route'

const ctx = (id = '5') => ({ params: Promise.resolve({ id }) })
const post = (cuerpo: unknown, id?: string) =>
  POST(new Request('http://localhost/x', { method: 'POST', body: JSON.stringify(cuerpo) }), ctx(id))

beforeEach(() => {
  vi.clearAllMocks()
  m.getTeacherViewer.mockResolvedValue({ id: 'docente', email: 'd@x.com' })
  m.leerGrupoParaImportar.mockResolvedValue({ id: 5, nombre: 'Matemática 3', existentes: ['Cami Paz'] })
  m.lugaresParaImportar.mockResolvedValue({ libres: null, limite: null })
  m.crearInvitaciones.mockImplementation(async (_g: number, nombres: string[]) => nombres.length)
})

describe('POST /api/teacher/grupos/[id]/importar', () => {
  it('rechaza a quien no es docente', async () => {
    m.getTeacherViewer.mockResolvedValue(null)
    expect((await post({ nombres: ['Ana'] })).status).toBe(403)
    expect(m.crearInvitaciones).not.toHaveBeenCalled()
  })

  it('un grupo que no es del docente es 404 y no crea nada', async () => {
    m.leerGrupoParaImportar.mockResolvedValue(null)
    expect((await post({ nombres: ['Ana'] })).status).toBe(404)
    expect(m.leerGrupoParaImportar).toHaveBeenCalledWith('docente', 5)
    expect(m.crearInvitaciones).not.toHaveBeenCalled()
  })

  it('crea de una vez, saltea repetidos y los que ya están, y lo cuenta', async () => {
    const r = await post({ nombres: ['Ana Gómez', 'ana gomez', 'Cami Paz', 'Beto Ruiz', ''] })
    const cuerpo = await r.json()
    expect(m.crearInvitaciones).toHaveBeenCalledTimes(1)
    expect(m.crearInvitaciones).toHaveBeenCalledWith(5, ['Ana Gómez', 'Beto Ruiz'])
    expect(cuerpo.creados).toBe(2)
    expect(cuerpo.saltados).toEqual([
      { nombre: 'ana gomez', motivo: 'repetido' },
      { nombre: 'Cami Paz', motivo: 'ya_esta' },
    ])
  })

  it('no crea de más que el cupo: crea los primeros y dice los que no entraron', async () => {
    const limite = { error: 'x', plan: { motivo: 'sin_cupo' } }
    m.lugaresParaImportar.mockResolvedValue({ libres: 1, limite })
    const cuerpo = await (await post({ nombres: ['Ana', 'Beto', 'Cami Nueva'] })).json()
    expect(m.crearInvitaciones).toHaveBeenCalledWith(5, ['Ana'])
    expect(cuerpo.creados).toBe(1)
    expect(cuerpo.saltados.map((s: { motivo: string }) => s.motivo)).toEqual(['sin_cupo', 'sin_cupo'])
    expect(cuerpo.limite).toEqual(limite)
  })

  it('sin ningún lugar: 402 y no crea nada', async () => {
    m.lugaresParaImportar.mockResolvedValue({ libres: 0, limite: { error: 'x', plan: { motivo: 'sin_cupo' } } })
    const r = await post({ nombres: ['Ana'] })
    expect(r.status).toBe(402)
    expect(m.crearInvitaciones).not.toHaveBeenCalled()
  })

  it('más de 200 nombres por pedido: 400', async () => {
    const nombres = Array.from({ length: 201 }, (_, i) => `Alumno ${i}`)
    expect((await post({ nombres })).status).toBe(400)
    expect(m.crearInvitaciones).not.toHaveBeenCalled()
  })

  it('cuerpo inválido o vacío: 400', async () => {
    expect((await post({ nombres: [] })).status).toBe(400)
    expect((await post({ nombres: ['  ', ''] })).status).toBe(400)
    expect((await post('hola')).status).toBe(400)
    expect((await post({ nombres: ['Ana'] }, 'abc')).status).toBe(400)
  })
})

describe('GET /api/teacher/grupos/[id]/importar', () => {
  it('devuelve los que ya están y los lugares', async () => {
    m.lugaresParaImportar.mockResolvedValue({ libres: 2, limite: null })
    const cuerpo = await (await GET(new Request('http://localhost/x'), ctx())).json()
    expect(cuerpo).toMatchObject({ existentes: ['Cami Paz'], libres: 2, grupo: { id: 5 } })
  })
  it('404 si el grupo no es suyo', async () => {
    m.leerGrupoParaImportar.mockResolvedValue(null)
    expect((await GET(new Request('http://localhost/x'), ctx())).status).toBe(404)
  })
})
