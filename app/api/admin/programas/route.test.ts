import { beforeEach, describe, expect, it, vi } from 'vitest'

const { admin, listarProgramas, crearBorrador, leerArchivoDePrograma } = vi.hoisted(() => ({
  admin: { actual: { email: 'admin@ejemplo.test', displayName: 'Admin' } as { email: string; displayName: string } | null },
  listarProgramas: vi.fn(),
  crearBorrador: vi.fn(),
  leerArchivoDePrograma: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => admin.actual }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/programas-compartidos-server', () => ({ listarProgramas, crearBorrador }))
vi.mock('@/lib/programas-compartidos-lectura-server', () => ({ leerArchivoDePrograma }))

import { GET, POST } from './route'

const LEIDO = {
  ok: true as const,
  metodo: 'ai' as const,
  respuesta: {
    units: [{ id: 'u-1', name: 'Unidad 1', topics: [{ id: 'u-1-t-1', name: 'Tema' }] }],
    titulo: 'Materia simulada',
    area: 'matematica',
    areaConfianza: 0.9,
    areaOrigen: 'ia',
    extractionMethod: 'ai' as const,
    topicCount: 1,
  },
}

function subir(...nombres: string[]) {
  const form = new FormData()
  for (const n of nombres) form.append('file', new File([new Uint8Array([1, 2, 3])], n, { type: 'application/pdf' }))
  return POST(new Request('http://x', { method: 'POST', body: form }))
}

beforeEach(() => {
  vi.clearAllMocks()
  admin.actual = { email: 'admin@ejemplo.test', displayName: 'Admin' }
  leerArchivoDePrograma.mockResolvedValue(LEIDO)
  crearBorrador.mockResolvedValue({ id: 5 })
})

describe('/api/admin/programas (BR1): permisos', () => {
  it('para quien no es admin, 404 y no lee ni escribe nada', async () => {
    admin.actual = null
    expect((await GET()).status).toBe(404)
    expect((await subir('a.pdf')).status).toBe(404)
    expect(listarProgramas).not.toHaveBeenCalled()
    expect(leerArchivoDePrograma).not.toHaveBeenCalled()
    expect(crearBorrador).not.toHaveBeenCalled()
  })
})

describe('/api/admin/programas (BR1): subir', () => {
  it('lee cada archivo una sola vez y deja un borrador por archivo', async () => {
    const res = await subir('uno.pdf', 'dos.pdf')
    expect(res.status).toBe(200)
    expect(leerArchivoDePrograma).toHaveBeenCalledTimes(2)
    expect(crearBorrador).toHaveBeenCalledTimes(2)
    expect(crearBorrador).toHaveBeenCalledWith(expect.objectContaining({ nombre: 'Materia simulada', nivel: 'Superior', creadoPor: 'admin@ejemplo.test', archivoNombre: 'uno.pdf' }))
    const { resultados } = await res.json()
    expect(resultados).toEqual([
      { archivo: 'uno.pdf', ok: true, id: 5 },
      { archivo: 'dos.pdf', ok: true, id: 5 },
    ])
  })

  it('un archivo que no se pudo leer no frena a los demás ni crea borrador', async () => {
    leerArchivoDePrograma.mockResolvedValueOnce({ ok: false, status: 422, error: 'No se pudo leer' }).mockResolvedValueOnce(LEIDO)
    const { resultados } = await (await subir('malo.pdf', 'bueno.pdf')).json()
    expect(resultados[0]).toEqual({ archivo: 'malo.pdf', ok: false, error: 'No se pudo leer' })
    expect(resultados[1].ok).toBe(true)
    expect(crearBorrador).toHaveBeenCalledTimes(1)
  })

  it('sin archivos: 400; demasiados: 400 sin leer', async () => {
    expect((await POST(new Request('http://x', { method: 'POST', body: new FormData() }))).status).toBe(400)
    expect((await subir('1.pdf', '2.pdf', '3.pdf', '4.pdf', '5.pdf', '6.pdf')).status).toBe(400)
    expect(leerArchivoDePrograma).not.toHaveBeenCalled()
  })

  it('sin la 071: 409 con qué falta', async () => {
    crearBorrador.mockResolvedValueOnce('sin_migracion')
    const res = await subir('a.pdf')
    expect(res.status).toBe(409)
    expect((await res.json()).error).toMatch(/071/)
    listarProgramas.mockResolvedValueOnce('sin_migracion')
    expect((await GET()).status).toBe(409)
  })
})

describe('LS386 · el peso total del lote se mira antes de leerlo', () => {
  it('un pedido que declara más de 5 archivos de 5 MB (más el formulario) da 413 sin leerlo', async () => {
    const res = await POST(new Request('http://x', { method: 'POST', body: 'x', headers: { 'content-length': String(26 * 1024 * 1024 + 600 * 1024) } }))
    expect(res.status).toBe(413)
    expect(leerArchivoDePrograma).not.toHaveBeenCalled()
    expect(crearBorrador).not.toHaveBeenCalled()
  })

  it('un lote de 5 archivos que cabe sigue pasando', async () => {
    const res = await subir('a.pdf', 'b.pdf')
    expect(res.status).toBe(200)
  })
})
