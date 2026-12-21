import { beforeEach, describe, expect, it, vi } from 'vitest'

const { admin, listarInstituciones, crearInstitucionDelPortal } = vi.hoisted(() => ({
  admin: { actual: { id: 'u-admin', email: 'admin@ejemplo.test', displayName: 'Admin' } as { id: string; email: string; displayName: string } | null },
  listarInstituciones: vi.fn(),
  crearInstitucionDelPortal: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => admin.actual }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/portal-institucion-server', async (orig) => {
  const real = await orig<typeof import('@/lib/portal-institucion-server')>()
  return { ...real, listarInstituciones, crearInstitucionDelPortal }
})
vi.mock('@/lib/db', () => ({ sql: vi.fn() }))

import { GET, POST } from './route'

const pedir = (cuerpo: unknown) => POST(new Request('http://x', { method: 'POST', body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) }))
const VALIDO = { nombre: 'Instituto Demo', slug: 'instituto-demo', descripcion: 'Corta', carreras: ['Tecnicatura Demo'] }

beforeEach(() => {
  vi.clearAllMocks()
  admin.actual = { id: 'u-admin', email: 'admin@ejemplo.test', displayName: 'Admin' }
})

describe('/api/admin/instituciones/portal', () => {
  it('quien no es admin recibe 404 y no se lee ni se escribe nada', async () => {
    admin.actual = null
    expect((await GET()).status).toBe(404)
    expect((await pedir(VALIDO)).status).toBe(404)
    expect(listarInstituciones).not.toHaveBeenCalled()
    expect(crearInstitucionDelPortal).not.toHaveBeenCalled()
  })

  it('GET devuelve la lista; sin la 074, 409', async () => {
    listarInstituciones.mockResolvedValue([{ id: 1 }])
    expect(await (await GET()).json()).toEqual({ instituciones: [{ id: 1 }] })
    listarInstituciones.mockResolvedValue('sin_migracion')
    expect((await GET()).status).toBe(409)
  })

  it('POST crea con los datos recortados', async () => {
    crearInstitucionDelPortal.mockResolvedValue({ ok: true, id: 7 })
    const r = await pedir({ ...VALIDO, nombre: '  Instituto   Demo ' })
    expect(await r.json()).toEqual({ id: 7 })
    expect(crearInstitucionDelPortal).toHaveBeenCalledWith(VALIDO, 'u-admin') // el id: creada_por es FK a users(id)
  })

  it.each([
    ['no es JSON', 'hola'],
    ['es un arreglo', []],
    ['sin nombre', { ...VALIDO, nombre: ' ' }],
    ['slug con mayúsculas', { ...VALIDO, slug: 'Instituto' }],
    ['slug corto', { ...VALIDO, slug: 'ab' }],
    ['slug de tipo equivocado', { ...VALIDO, slug: 5 }],
  ])('POST con un cuerpo inválido (%s): 400 y no escribe', async (_n, cuerpo) => {
    expect((await pedir(cuerpo)).status).toBe(400)
    expect(crearInstitucionDelPortal).not.toHaveBeenCalled()
  })

  it('POST con slug repetido: 409 en el campo slug', async () => {
    crearInstitucionDelPortal.mockResolvedValue({ ok: false, motivo: 'slug_repetido' })
    const r = await pedir(VALIDO)
    expect(r.status).toBe(409)
    expect((await r.json()).campo).toBe('slug')
  })

  it('POST sin la 074: 409 con el aviso; una falla inesperada: 500', async () => {
    crearInstitucionDelPortal.mockResolvedValue({ ok: false, motivo: 'sin_migracion' })
    expect((await pedir(VALIDO)).status).toBe(409)
    crearInstitucionDelPortal.mockRejectedValue(new Error('boom'))
    expect((await pedir(VALIDO)).status).toBe(500)
  })
})
