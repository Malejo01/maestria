import { beforeEach, describe, expect, it, vi } from 'vitest'

const { admin, obtenerInstitucion, editarInstitucion, guardarCalendario } = vi.hoisted(() => ({
  admin: { actual: { email: 'admin@ejemplo.test' } as { email: string } | null },
  obtenerInstitucion: vi.fn(),
  editarInstitucion: vi.fn(),
  guardarCalendario: vi.fn(),
}))
vi.mock('@/lib/instituciones-calendario-server', async (orig) => ({ ...(await orig<typeof import('@/lib/instituciones-calendario-server')>()), guardarCalendario }))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => admin.actual }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/portal-institucion-server', async (orig) => ({ ...(await orig<typeof import('@/lib/portal-institucion-server')>()), obtenerInstitucion, editarInstitucion }))
vi.mock('@/lib/db', () => ({ sql: vi.fn() }))

import { GET, PATCH } from './route'

const ctx = (id: string) => ({ params: Promise.resolve({ id }) })
const VALIDO = { nombre: 'Instituto Demo', slug: 'instituto-demo', descripcion: '', carreras: [] }
const patch = (id: string, cuerpo: unknown) => PATCH(new Request('http://x', { method: 'PATCH', body: JSON.stringify(cuerpo) }), ctx(id))

beforeEach(() => {
  vi.clearAllMocks()
  admin.actual = { email: 'admin@ejemplo.test' }
})

describe('/api/admin/instituciones/portal/[id]', () => {
  it('quien no es admin: 404 sin tocar la base', async () => {
    admin.actual = null
    expect((await GET(new Request('http://x'), ctx('1'))).status).toBe(404)
    expect((await patch('1', VALIDO)).status).toBe(404)
    expect(obtenerInstitucion).not.toHaveBeenCalled()
    expect(editarInstitucion).not.toHaveBeenCalled()
  })

  it.each(['abc', '0', '-1', '1.5', '99999999999'])('un id mal formado (%s): 404 y no llega a la base', async (id) => {
    expect((await GET(new Request('http://x'), ctx(id))).status).toBe(404)
    expect((await patch(id, VALIDO)).status).toBe(404)
    expect(obtenerInstitucion).not.toHaveBeenCalled()
    expect(editarInstitucion).not.toHaveBeenCalled()
  })

  it('GET: el instituto, o 404, o 409 sin la 074', async () => {
    obtenerInstitucion.mockResolvedValue({ id: 3 })
    expect(await (await GET(new Request('http://x'), ctx('3'))).json()).toEqual({ institucion: { id: 3 } })
    obtenerInstitucion.mockResolvedValue(null)
    expect((await GET(new Request('http://x'), ctx('3'))).status).toBe(404)
    obtenerInstitucion.mockResolvedValue('sin_migracion')
    expect((await GET(new Request('http://x'), ctx('3'))).status).toBe(409)
  })

  it('PATCH guarda; con datos inválidos 400; slug repetido 409 en el campo; inexistente 404; sin la 074 409', async () => {
    editarInstitucion.mockResolvedValue({ ok: true, id: 3 })
    expect((await patch('3', VALIDO)).status).toBe(200)
    expect(editarInstitucion).toHaveBeenCalledWith(3, VALIDO)
    expect((await patch('3', { ...VALIDO, slug: 'X' })).status).toBe(400)
    editarInstitucion.mockResolvedValue({ ok: false, motivo: 'slug_repetido' })
    const r = await patch('3', VALIDO)
    expect(r.status).toBe(409)
    expect((await r.json()).campo).toBe('slug')
    editarInstitucion.mockResolvedValue({ ok: false, motivo: 'no_existe' })
    expect((await patch('3', VALIDO)).status).toBe(404)
    editarInstitucion.mockResolvedValue({ ok: false, motivo: 'sin_migracion' })
    expect((await patch('3', VALIDO)).status).toBe(409)
  })
})

describe('COM4b · PATCH { calendario }', () => {
  const CAL = [{ tipo: 'mesa', nombre: 'Mesa de febrero', desde: '2027-02-08', hasta: '2027-03-12' }]

  it('quien no es admin: 404 como el resto de la ruta, sin escribir', async () => {
    admin.actual = null
    expect((await patch('3', { calendario: CAL })).status).toBe(404)
    expect(guardarCalendario).not.toHaveBeenCalled()
  })

  it('guarda un calendario válido y no toca los otros datos', async () => {
    guardarCalendario.mockResolvedValue({ ok: true })
    const r = await patch('3', { calendario: CAL })
    expect(r.status).toBe(200)
    expect(guardarCalendario).toHaveBeenCalledWith(3, CAL)
    expect(editarInstitucion).not.toHaveBeenCalled()
  })

  it('un calendario vacío es válido (lo deja sin turnos)', async () => {
    guardarCalendario.mockResolvedValue({ ok: true })
    expect((await patch('3', { calendario: [] })).status).toBe(200)
    expect(guardarCalendario).toHaveBeenCalledWith(3, [])
  })

  it.each([
    ['una fecha imposible', [{ ...CAL[0], desde: '2027-02-30' }], 'fecha'],
    ['desde después de hasta', [{ ...CAL[0], desde: '2027-04-01' }], 'orden'],
    ['no es una lista', { tipo: 'mesa' }, 'forma'],
  ])('400 con %s, con el motivo y sin escribir', async (_t, calendario, motivo) => {
    const r = await patch('3', { calendario })
    expect(r.status).toBe(400)
    expect(await r.json()).toMatchObject({ campo: 'calendario', motivo })
    expect(guardarCalendario).not.toHaveBeenCalled()
  })

  it('el 400 dice qué turno tiene el problema', async () => {
    const r = await patch('3', { calendario: [CAL[0], { ...CAL[0], nombre: 'x' }] })
    expect(await r.json()).toMatchObject({ motivo: 'nombre', indice: 1 })
  })

  it('sin la 081: 409 y no escribe', async () => {
    guardarCalendario.mockResolvedValue({ ok: false, motivo: 'sin_migracion' })
    const r = await patch('3', { calendario: CAL })
    expect(r.status).toBe(409)
    expect((await r.json()).error).toMatch(/081/)
  })

  it('un instituto que no existe: 404', async () => {
    guardarCalendario.mockResolvedValue({ ok: false, motivo: 'no_existe' })
    expect((await patch('3', { calendario: CAL })).status).toBe(404)
  })
})
