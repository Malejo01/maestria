/** K20-1 · «Cargar a mano»: un borrador sin IA, con un temario sembrado. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ admin: vi.fn(), crear: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: m.admin }))
vi.mock('@/lib/programas-compartidos-server', () => ({ crearBorrador: m.crear }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { POST } from './route'

const mandar = (cuerpo: string) => POST(new Request('http://x', { method: 'POST', body: cuerpo }))
const conNombre = (nombre: string) => mandar(JSON.stringify({ nombre }))

beforeEach(() => {
  vi.clearAllMocks()
  m.admin.mockResolvedValue({ id: 'admin-1' })
  m.crear.mockResolvedValue({ id: 9 })
})

describe('POST /api/admin/programas/manual', () => {
  it('sin admin, 404 y no crea nada', async () => {
    m.admin.mockResolvedValue(null)
    expect((await conNombre('Física')).status).toBe(404)
    expect(m.crear).not.toHaveBeenCalled()
  })

  it('crea el borrador Superior con «Unidad nueva» y «Tema nuevo», sin IA ni archivo', async () => {
    const res = await conNombre('  Física II ')
    expect(await res.json()).toEqual({ id: 9 })
    expect(m.crear).toHaveBeenCalledWith({
      nombre: 'Física II',
      carrera: '',
      anio: null,
      nivel: 'Superior',
      unidades: [{ id: 'u-1', name: 'Unidad nueva', topics: [{ id: 'u-1-t-1', name: 'Tema nuevo' }] }],
      perfil: null,
      archivoNombre: null,
      creadoPor: 'admin-1',
    })
  })

  it('sin nombre, 400', async () => {
    expect((await conNombre('   ')).status).toBe(400)
    expect(m.crear).not.toHaveBeenCalled()
  })

  it.each(['', 'basura', 'null', '[1]'])('cuerpo «%s»: 400', async (cuerpo) => {
    expect((await mandar(cuerpo)).status).toBe(400)
  })

  it('sin la 071, 409; si falla la base, 500', async () => {
    m.crear.mockResolvedValue('sin_migracion')
    expect((await conNombre('F')).status).toBe(409)
    m.crear.mockRejectedValue(new Error('caída'))
    expect((await conNombre('F')).status).toBe(500)
  })
})
