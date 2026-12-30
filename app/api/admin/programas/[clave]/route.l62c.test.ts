/** L62 · Publicar con los textos de relleno de «Cargar a mano» no pasa. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ temario: [] as unknown[], estado: 'borrador', cambiar: vi.fn(), actualizar: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => ({ id: 'a' }) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/pedido-de-materia-server', () => ({ avisarMateriaPublicada: vi.fn(), borrarEmailsDelAviso: vi.fn() }))
vi.mock('@/lib/programas-compartidos-server', () => ({
  obtenerPrograma: async () => ({ id: 3, nombre: 'F', carrera: '', anio: null, nivel: 'Superior', estado: m.estado, temario: m.temario }),
  actualizarPrograma: m.actualizar,
  cambiarEstado: m.cambiar,
}))

import { PATCH } from './route'

const unidad = (name: string, tema: string) => [{ id: 'u-1', name, topics: [{ id: 'u-1-t-1', name: tema }] }]
const pedir = (cuerpo: object) => PATCH(new Request('http://x', { method: 'PATCH', body: JSON.stringify(cuerpo) }), { params: Promise.resolve({ clave: '3' }) })

beforeEach(() => {
  vi.clearAllMocks()
  m.cambiar.mockResolvedValue('ok')
  m.actualizar.mockResolvedValue('ok')
  m.estado = 'borrador'
  m.temario = unidad('Cinemática', 'MRU')
})

describe('textos de relleno', () => {
  it.each([['Unidad nueva', 'MRU'], ['Cinemática', 'Tema nuevo'], ['Cinemática', '  tema NUEVO ']])('no publica lo guardado con «%s» / «%s»', async (name, tema) => {
    m.temario = unidad(name, tema)
    expect((await pedir({ estado: 'publicado' })).status).toBe(400)
    expect(m.cambiar).not.toHaveBeenCalled()
  })

  it('al guardar y publicar juntos, no guarda ni publica', async () => {
    expect((await pedir({ estado: 'publicado', temario: unidad('Unidad nueva', 'MRU') })).status).toBe(400)
    expect(m.actualizar).not.toHaveBeenCalled()
    expect(m.cambiar).not.toHaveBeenCalled()
  })

  it('guardar un borrador con relleno sigue pudiéndose', async () => {
    expect((await pedir({ temario: unidad('Unidad nueva', 'Tema nuevo') })).status).toBe(200)
  })

  it('guardar uno ya publicado con relleno, no', async () => {
    m.estado = 'publicado'
    expect((await pedir({ temario: unidad('Cinemática', 'Tema nuevo') })).status).toBe(400)
    expect(m.actualizar).not.toHaveBeenCalled()
  })

  it('archivar uno con relleno, sí', async () => {
    m.temario = unidad('Unidad nueva', 'Tema nuevo')
    expect((await pedir({ estado: 'archivado' })).status).toBe(200)
  })
})
