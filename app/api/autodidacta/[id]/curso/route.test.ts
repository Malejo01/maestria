import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  viewer: { actual: { id: 'alu-1', isGuest: false } as { id: string; isGuest: boolean } | null },
  disponibles: vi.fn(),
  salir: vi.fn(),
  cambiar: vi.fn(),
  leer: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => m.viewer.actual }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: m.disponibles, salir: m.salir, cambiarConsentimientoDelCurso: m.cambiar }))
vi.mock('@/lib/progreso-compartido-server', () => ({ leerConsentimiento: m.leer }))

import { DELETE, GET, PUT } from './route'

const params = (id = '70') => ({ params: Promise.resolve({ id }) })
const put = (cuerpo: unknown, id = '70') => PUT(new Request('http://x', { method: 'PUT', body: JSON.stringify(cuerpo) }), params(id))
const del = (id = '70') => DELETE(new Request('http://x', { method: 'DELETE' }), params(id))
const get = (id = '70') => GET(new Request('http://x'), params(id))

beforeEach(() => {
  vi.clearAllMocks()
  m.viewer.actual = { id: 'alu-1', isGuest: false }
  m.disponibles.mockResolvedValue(true)
  m.salir.mockResolvedValue(true)
  m.cambiar.mockResolvedValue({ compartir: true, compartidoEn: 'x', retiradoEn: null })
  m.leer.mockResolvedValue({ vigente: false, compartidoEn: null, retiradoEn: null, curso: { id: 4, nombre: 'Análisis I', docente: 'Ana Docente' } })
})

describe('/api/autodidacta/[id]/curso (BZ2)', () => {
  it('la válvula: GET, PUT y DELETE dan 404 con cualquier llave apagada, sin tocar nada', async () => {
    m.disponibles.mockResolvedValue(false)
    expect((await get()).status).toBe(404)
    expect((await put({ compartir: true })).status).toBe(404)
    expect((await del()).status).toBe(404)
    expect(m.leer).not.toHaveBeenCalled()
    expect(m.cambiar).not.toHaveBeenCalled()
    expect(m.salir).not.toHaveBeenCalled()
  })
  it('sin sesión o invitado: 401 y no escribe', async () => {
    for (const quien of [null, { id: 'g', isGuest: true }]) {
      m.viewer.actual = quien
      expect((await get()).status).toBe(401)
      expect((await put({ compartir: true })).status).toBe(401)
      expect((await del()).status).toBe(401)
    }
    expect(m.cambiar).not.toHaveBeenCalled()
    expect(m.salir).not.toHaveBeenCalled()
  })
  it('GET: el curso con lo que se comparte hoy; sin curso, { curso: null }', async () => {
    expect(await (await get()).json()).toEqual({ curso: { nombre: 'Análisis I', docente: 'Ana Docente' }, compartir: false, respondio: false })
    expect(m.leer).toHaveBeenCalledWith('alu-1', 70)
    m.leer.mockResolvedValue({ vigente: false, compartidoEn: null, retiradoEn: null, curso: null })
    expect(await (await get()).json()).toEqual({ curso: null })
  })
  it('PUT cambia el consentimiento hacia la docente, con el id de la sesión', async () => {
    expect(await (await put({ compartir: true })).json()).toEqual({ compartir: true })
    expect(m.cambiar).toHaveBeenCalledWith('alu-1', 70, true)
  })
  it('IDOR: una materia ajena o una materia sin curso (o con el curso cerrado): el mismo 404 vacío en GET, PUT y DELETE', async () => {
    m.leer.mockResolvedValue(null)
    m.cambiar.mockResolvedValue('ajena')
    m.salir.mockResolvedValue(false)
    for (const r of [await get(), await put({ compartir: true }), await del()]) {
      expect(r.status).toBe(404)
      expect(await r.text()).toBe('')
    }
    m.cambiar.mockResolvedValue('sin_curso')
    const sinCurso = await put({ compartir: true })
    expect(sinCurso.status).toBe(404)
    expect(await sinCurso.text()).toBe('')
  })
  it('DELETE: sale del curso', async () => {
    expect(await (await del()).json()).toEqual({ ok: true })
    expect(m.salir).toHaveBeenCalledWith('alu-1', 70)
  })
  it.each([[{}], [{ compartir: 'si' }], [{ compartir: 1 }], [{ compartir: true, userId: 'otra' }]])('Zod · PUT %j: 400', async (c) => {
    expect((await put(c)).status).toBe(400)
    expect(m.cambiar).not.toHaveBeenCalled()
  })
  it.each(['abc', '0', '-1', '7.5', '3000000000'])('un id que no existe (%s): 404 sin consultar', async (id) => {
    expect((await get(id)).status).toBe(404)
    expect((await put({ compartir: true }, id)).status).toBe(404)
    expect((await del(id)).status).toBe(404)
    expect(m.cambiar).not.toHaveBeenCalled()
  })
})
