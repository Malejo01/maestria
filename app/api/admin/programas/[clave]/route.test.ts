import { beforeEach, describe, expect, it, vi } from 'vitest'

const { admin, obtenerPrograma, actualizarPrograma, cambiarEstado, avisarMateriaPublicada, borrarEmailsDelAviso } = vi.hoisted(() => ({
  admin: { actual: { email: 'admin@ejemplo.test', displayName: 'Admin' } as { email: string; displayName: string } | null },
  obtenerPrograma: vi.fn(),
  actualizarPrograma: vi.fn(),
  cambiarEstado: vi.fn(),
  avisarMateriaPublicada: vi.fn(),
  borrarEmailsDelAviso: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => admin.actual }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/programas-compartidos-server', () => ({ obtenerPrograma, actualizarPrograma, cambiarEstado }))
vi.mock('@/lib/pedido-de-materia-server', () => ({ avisarMateriaPublicada, borrarEmailsDelAviso }))

import { GET, PATCH } from './route'

const PROGRAMA = {
  id: 7, slug: null, nombre: 'Materia simulada', carrera: 'Carrera ficticia', anio: 2, nivel: 'Superior', estado: 'borrador',
  temario: [{ id: 'u-1', name: 'U', topics: [{ id: 'u-1-t-1', name: 'T' }] }],
}
const params = (clave = '7') => ({ params: Promise.resolve({ clave }) })
const parchar = (body: unknown, clave?: string) => PATCH(new Request('http://x', { method: 'PATCH', body: JSON.stringify(body) }), params(clave))

beforeEach(() => {
  vi.clearAllMocks()
  admin.actual = { email: 'admin@ejemplo.test', displayName: 'Admin' }
  obtenerPrograma.mockResolvedValue(PROGRAMA)
  actualizarPrograma.mockResolvedValue('ok')
  cambiarEstado.mockResolvedValue({ ...PROGRAMA, estado: 'publicado', slug: 'abcdefg' })
  avisarMateriaPublicada.mockResolvedValue({ estado: 'apagado', enviados: 0, omitidos: 0, errores: 0 })
  borrarEmailsDelAviso.mockResolvedValue(0)
})

describe('/api/admin/programas/[clave] (BR1): permisos', () => {
  it('para quien no es admin, 404 en GET y PATCH, sin tocar la base', async () => {
    admin.actual = null
    expect((await GET(new Request('http://x'), params())).status).toBe(404)
    expect((await parchar({ estado: 'publicado' })).status).toBe(404)
    expect((await parchar({ nombre: 'X' })).status).toBe(404)
    expect(obtenerPrograma).not.toHaveBeenCalled()
    expect(actualizarPrograma).not.toHaveBeenCalled()
    expect(cambiarEstado).not.toHaveBeenCalled()
  })
})

describe('/api/admin/programas/[clave] (BR1): editar y publicar', () => {
  it('GET: el programa; si no existe, 404', async () => {
    expect((await GET(new Request('http://x'), params())).status).toBe(200)
    obtenerPrograma.mockResolvedValueOnce(null)
    expect((await GET(new Request('http://x'), params('zzzzzzz'))).status).toBe(404)
  })

  it('guarda datos y temario ya recortados y renumerados', async () => {
    const res = await parchar({ nombre: '  Nueva ', temario: [{ id: 'x', name: ' A ', topics: [{ id: 'y', name: ' t ' }, { id: 'z', name: '' }] }] })
    expect(res.status).toBe(200)
    expect(actualizarPrograma).toHaveBeenCalledWith(7, { nombre: 'Nueva', carrera: 'Carrera ficticia', anio: 2, nivel: 'Superior' }, [{ id: 'u-1', name: 'A', topics: [{ id: 'u-1-t-1', name: 't' }] }], undefined)
    expect(cambiarEstado).not.toHaveBeenCalled()
  })

  it('un temario con una unidad sin temas es 400 y no guarda', async () => {
    const res = await parchar({ temario: [{ id: 'x', name: 'Vacía', topics: [] }] })
    expect(res.status).toBe(400)
    expect(actualizarPrograma).not.toHaveBeenCalled()
  })

  it('publicar con cambios guarda primero y publica después', async () => {
    const orden: string[] = []
    actualizarPrograma.mockImplementation(async () => (orden.push('guardar'), 'ok'))
    cambiarEstado.mockImplementation(async () => (orden.push('estado'), { ...PROGRAMA, estado: 'publicado', slug: 'abcdefg' }))
    expect((await parchar({ nombre: 'Otra', estado: 'publicado' })).status).toBe(200)
    expect(orden).toEqual(['guardar', 'estado'])
  })

  it('si el guardado falla por datos, no publica', async () => {
    expect((await parchar({ nombre: '  ', estado: 'publicado' })).status).toBe(400)
    expect(cambiarEstado).not.toHaveBeenCalled()
  })

  it('una transición que no se puede hacer: 409; un estado inventado o un pedido vacío: 400', async () => {
    cambiarEstado.mockResolvedValueOnce('transicion')
    expect((await parchar({ estado: 'borrador' })).status).toBe(409)
    expect((await parchar({ estado: 'inventado' })).status).toBe(400)
    expect((await parchar({})).status).toBe(400)
  })

  it('si otra persona guardó en el medio: 409 con codigo conflicto, y no se pisa', async () => {
    actualizarPrograma.mockResolvedValueOnce('conflicto')
    const res = await parchar({ nombre: 'Otra', version: '2026-12-11 10:00:00.123456+00' })
    expect(res.status).toBe(409)
    expect(await res.json()).toMatchObject({ codigo: 'conflicto' })
    expect(actualizarPrograma).toHaveBeenCalledWith(7, expect.anything(), expect.anything(), '2026-12-11 10:00:00.123456+00')
    cambiarEstado.mockResolvedValueOnce('conflicto')
    expect((await parchar({ estado: 'archivado', version: 'viejo' })).status).toBe(409)
    expect(cambiarEstado).toHaveBeenLastCalledWith(7, 'archivado', 'viejo')
  })

  it('archivar manda solo el estado: no guarda el formulario', async () => {
    expect((await parchar({ estado: 'archivado' })).status).toBe(200)
    expect(actualizarPrograma).not.toHaveBeenCalled()
  })

  it('un cuerpo enorme es 413 y no se mira', async () => {
    const res = await PATCH(new Request('http://x', { method: 'PATCH', body: JSON.stringify({ nombre: 'x'.repeat(500_000) }) }), params())
    expect(res.status).toBe(413)
    expect(obtenerPrograma).not.toHaveBeenCalled()
  })

  it('un id que no entra en int4 es 404, no 500', async () => {
    obtenerPrograma.mockResolvedValueOnce(null)
    expect((await GET(new Request('http://x'), params('99999999999999999999'))).status).toBe(404)
    obtenerPrograma.mockResolvedValueOnce(null)
    expect((await parchar({ estado: 'publicado' }, '99999999999999999999')).status).toBe(404)
  })

  it('sin la 071: 409', async () => {
    obtenerPrograma.mockResolvedValueOnce('sin_migracion')
    expect((await parchar({ estado: 'publicado' })).status).toBe(409)
  })
})

describe('/api/admin/programas/[clave] (COM8b): el aviso al publicar la materia pedida', () => {
  it('al publicar, después de cambiarEstado, avisa a quien la pidió; no al archivar ni al editar', async () => {
    const orden: string[] = []
    cambiarEstado.mockImplementation(async () => (orden.push('estado'), { ...PROGRAMA, estado: 'publicado', slug: 'abcdefg' }))
    avisarMateriaPublicada.mockImplementation(async () => (orden.push('aviso'), { estado: 'enviado', enviados: 1, omitidos: 0, errores: 0 }))
    expect((await parchar({ estado: 'publicado' })).status).toBe(200)
    await vi.waitFor(() => expect(avisarMateriaPublicada).toHaveBeenCalledWith(7))
    expect(orden).toEqual(['estado', 'aviso'])
    expect(borrarEmailsDelAviso).not.toHaveBeenCalled()

    avisarMateriaPublicada.mockClear()
    await parchar({ nombre: 'Solo edito' })
    await parchar({ estado: 'archivado' })
    expect(avisarMateriaPublicada).not.toHaveBeenCalled()
  })

  it('archivar borra el email de los avisos que seguían pendientes', async () => {
    expect((await parchar({ estado: 'archivado' })).status).toBe(200)
    await vi.waitFor(() => expect(borrarEmailsDelAviso).toHaveBeenCalledWith(7))
  })

  it('no avisa si el cambio de estado no se hizo (transición, conflicto)', async () => {
    cambiarEstado.mockResolvedValueOnce('transicion')
    await parchar({ estado: 'publicado' })
    cambiarEstado.mockResolvedValueOnce('conflicto')
    await parchar({ estado: 'publicado', version: 'viejo' })
    expect(avisarMateriaPublicada).not.toHaveBeenCalled()
  })

  it('4 · si el aviso falla (rechaza o lanza), el admin recibe igual su 200', async () => {
    avisarMateriaPublicada.mockRejectedValueOnce(new Error('Resend caído'))
    const res = await parchar({ estado: 'publicado' })
    expect(res.status).toBe(200)
    avisarMateriaPublicada.mockImplementationOnce(() => {
      throw new Error('síncrono')
    })
    expect((await parchar({ estado: 'publicado' })).status).toBe(200)
  })

  it('no espera al aviso para responder', async () => {
    avisarMateriaPublicada.mockReturnValueOnce(new Promise(() => undefined))
    const res = await Promise.race([parchar({ estado: 'publicado' }), new Promise<'tarde'>((r) => setTimeout(() => r('tarde'), 500))])
    expect(res).not.toBe('tarde')
  })
})

