/** K20-3 · Publicar sin mandar temario valida lo que está guardado. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ temario: [] as unknown[], cambiar: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => ({ id: 'a' }) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/pedido-de-materia-server', () => ({ avisarMateriaPublicada: vi.fn(), borrarEmailsDelAviso: vi.fn() }))
vi.mock('@/lib/programas-compartidos-server', () => ({
  obtenerPrograma: async () => ({ id: 3, nombre: 'F', carrera: '', anio: null, nivel: 'Superior', estado: 'borrador', temario: m.temario }),
  actualizarPrograma: vi.fn(),
  cambiarEstado: m.cambiar,
}))

import { PATCH } from './route'

const estado = (valor: string) => PATCH(new Request('http://x', { method: 'PATCH', body: JSON.stringify({ estado: valor }) }), { params: Promise.resolve({ clave: '3' }) })

beforeEach(() => {
  vi.clearAllMocks()
  m.cambiar.mockResolvedValue('ok')
  m.temario = [{ id: 'u-1', name: 'U', topics: [] }]
})

describe('PATCH solo con estado', () => {
  it('publicar un temario guardado que no pasa: 400 y no publica', async () => {
    const res = await estado('publicado')
    expect(res.status).toBe(400)
    expect((await res.json()).error).toContain('U')
    expect(m.cambiar).not.toHaveBeenCalled()
  })

  it('uno válido se publica', async () => {
    m.temario = [{ id: 'u-1', name: 'U', topics: [{ id: 'u-1-t-1', name: 'T' }] }]
    expect((await estado('publicado')).status).toBe(200)
    expect(m.cambiar).toHaveBeenCalledWith(3, 'publicado', undefined)
  })

  it('archivar no lo mira', async () => {
    expect((await estado('archivado')).status).toBe(200)
  })
})
