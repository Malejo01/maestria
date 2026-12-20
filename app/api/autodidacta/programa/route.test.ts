import { beforeEach, describe, expect, it, vi } from 'vitest'

const { viewer, servidor } = vi.hoisted(() => ({
  viewer: { actual: { id: 'sofia', isGuest: false } as { id: string; isGuest: boolean } | null },
  servidor: {
    obtenerPublicadoPorSlug: vi.fn(),
    materiaDelProgramaDe: vi.fn(),
    crearMateriaDelPrograma: vi.fn(),
    leerAutodidacta: vi.fn(),
    escribirContextoDelAlumno: vi.fn(),
  },
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => viewer.actual }))
vi.mock('@/lib/programas-compartidos-server', () => ({ obtenerPublicadoPorSlug: servidor.obtenerPublicadoPorSlug }))
vi.mock('@/lib/materia-del-programa-server', () => ({ materiaDelProgramaDe: servidor.materiaDelProgramaDe, crearMateriaDelPrograma: servidor.crearMateriaDelPrograma }))
vi.mock('@/lib/autodidacta-server', () => ({ leerAutodidacta: servidor.leerAutodidacta }))
vi.mock('@/lib/contexto-alumno-server', () => ({ escribirContextoDelAlumno: servidor.escribirContextoDelAlumno }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { POST } from './route'
import { PREPARAR } from '@/lib/textos'

const SLUG = 'abcdefg'
const pedido = (body: unknown) => new Request('http://localhost:3000/api/autodidacta/programa', { method: 'POST', body: JSON.stringify(body) })
const manana = () => new Date(Date.now() + 40 * 86_400_000).toISOString().slice(0, 10)

beforeEach(() => {
  vi.clearAllMocks()
  viewer.actual = { id: 'sofia', isGuest: false }
  servidor.obtenerPublicadoPorSlug.mockResolvedValue({ id: 7, slug: SLUG, nombre: 'Didáctica' })
  servidor.materiaDelProgramaDe.mockResolvedValue(null)
  servidor.leerAutodidacta.mockResolvedValue({ disponible: true, materias: [], archivadas: [] })
  servidor.crearMateriaDelPrograma.mockResolvedValue({ id: 91, creada: true })
})

describe('BR2 · POST /api/autodidacta/programa', () => {
  it('sin cuenta o como invitado: 401 y no crea nada', async () => {
    for (const actual of [null, { id: 'g', isGuest: true }]) {
      viewer.actual = actual
      expect((await POST(pedido({ programa: SLUG }))).status).toBe(401)
    }
    expect(servidor.crearMateriaDelPrograma).not.toHaveBeenCalled()
  })

  it('un slug raro o un programa que no está publicado: 404 con el texto del link inactivo', async () => {
    const raro = await POST(pedido({ programa: '<script>' }))
    expect(raro.status).toBe(404)
    expect((await raro.json()).error).toMatch(/ya no está activo/)
    servidor.obtenerPublicadoPorSlug.mockResolvedValue(null)
    expect((await POST(pedido({ programa: SLUG }))).status).toBe(404)
    expect(servidor.crearMateriaDelPrograma).not.toHaveBeenCalled()
  })

  it('crea la materia con la fecha y SIN compartir por defecto', async () => {
    const r = await POST(pedido({ programa: SLUG, fechaExamen: manana() }))
    expect(await r.json()).toEqual({ id: 91, creada: true })
    expect(servidor.crearMateriaDelPrograma).toHaveBeenCalledWith('sofia', expect.objectContaining({ id: 7 }), { fechaExamen: manana(), compartir: false }, { conTope: 5 })
    expect(servidor.escribirContextoDelAlumno).toHaveBeenCalledWith('sofia')
  })

  it('«todavía no sé» crea sin fecha; solo un true explícito comparte', async () => {
    await POST(pedido({ programa: SLUG, fechaExamen: null, compartir: 'true' }))
    expect(servidor.crearMateriaDelPrograma).toHaveBeenLastCalledWith('sofia', expect.anything(), { fechaExamen: null, compartir: false }, { conTope: 5 })
    await POST(pedido({ programa: SLUG, compartir: true }))
    expect(servidor.crearMateriaDelPrograma).toHaveBeenLastCalledWith('sofia', expect.anything(), { fechaExamen: null, compartir: true }, { conTope: 5 })
  })

  it('una fecha pasada o imposible: 400', async () => {
    expect((await POST(pedido({ programa: SLUG, fechaExamen: '2020-01-01' }))).status).toBe(400)
    expect((await POST(pedido({ programa: SLUG, fechaExamen: 'mañana' }))).status).toBe(400)
    expect(servidor.crearMateriaDelPrograma).not.toHaveBeenCalled()
  })

  it('si ya tiene la materia de ese programa, devuelve esa y no crea otra', async () => {
    servidor.materiaDelProgramaDe.mockResolvedValue(33)
    const r = await POST(pedido({ programa: SLUG, fechaExamen: manana(), compartir: true }))
    expect(await r.json()).toEqual({ id: 33, creada: false })
    expect(servidor.crearMateriaDelPrograma).not.toHaveBeenCalled()
  })

  it('si el INSERT encontró la materia (carrera entre dos pedidos), devuelve la existente sin tocar el contexto', async () => {
    servidor.crearMateriaDelPrograma.mockResolvedValue({ id: 33, creada: false })
    const r = await POST(pedido({ programa: SLUG }))
    expect(await r.json()).toEqual({ id: 33, creada: false })
    expect(servidor.escribirContextoDelAlumno).not.toHaveBeenCalled()
  })

  it('CQ2 · con el tope lleno: 409 con tope: true y el texto de /preparar; no toca el contexto', async () => {
    servidor.crearMateriaDelPrograma.mockResolvedValue('tope')
    const r = await POST(pedido({ programa: SLUG, fechaExamen: manana() }))
    expect(r.status).toBe(409)
    expect(await r.json()).toEqual({ error: PREPARAR.programa.topeDeMaterias, tope: true })
    expect(servidor.escribirContextoDelAlumno).not.toHaveBeenCalled()
  })

  it('CQ2 · volver a una materia que ya tiene sigue andando con el tope lleno: el tope se mira después de yaTiene', async () => {
    servidor.materiaDelProgramaDe.mockResolvedValue(33)
    servidor.crearMateriaDelPrograma.mockResolvedValue('tope')
    const r = await POST(pedido({ programa: SLUG, fechaExamen: manana() }))
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ id: 33, creada: false })
    expect(servidor.crearMateriaDelPrograma).not.toHaveBeenCalled()
  })

  it('un error del servidor: 500 sin filtrar el detalle', async () => {
    servidor.crearMateriaDelPrograma.mockRejectedValue(new Error('detalle interno'))
    const r = await POST(pedido({ programa: SLUG }))
    expect(r.status).toBe(500)
    expect(JSON.stringify(await r.json())).not.toMatch(/detalle interno/)
  })
})
