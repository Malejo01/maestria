import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS499 · POST /api/autodidacta/materias: solo cuentas; la materia nace con el id de la sesión. */
const { getViewer, leerAutodidacta, crearMateriaPersonal, escribirContextoDelAlumno, captureRouteFailure } = vi.hoisted(() => ({
  getViewer: vi.fn(),
  leerAutodidacta: vi.fn(),
  crearMateriaPersonal: vi.fn(),
  escribirContextoDelAlumno: vi.fn(),
  captureRouteFailure: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getViewer }))
vi.mock('@/lib/autodidacta-server', () => ({ leerAutodidacta, crearMateriaPersonal }))
vi.mock('@/lib/contexto-alumno-server', () => ({ escribirContextoDelAlumno }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure }))

import { POST } from './route'
import { AUTODIDACTA } from '@/lib/textos'

const futuro = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10)
const valido = { nombre: 'Historia', fechaExamen: futuro, unidades: [{ name: 'U1', topics: [{ name: 'T1' }] }] }
const pedido = (cuerpo: unknown) => new Request('http://x', { method: 'POST', body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) })

beforeEach(() => {
  vi.clearAllMocks()
  getViewer.mockResolvedValue({ id: 'alumna-1', isGuest: false })
  leerAutodidacta.mockResolvedValue({ disponible: true })
  crearMateriaPersonal.mockResolvedValue(12)
})

describe('LS499 · POST /api/autodidacta/materias', () => {
  it('sin sesión o invitado: 401 y no se crea nada', async () => {
    getViewer.mockResolvedValue(null)
    expect((await POST(pedido(valido))).status).toBe(401)
    getViewer.mockResolvedValue({ id: 'g', isGuest: true })
    expect((await POST(pedido(valido))).status).toBe(401)
    expect(crearMateriaPersonal).not.toHaveBeenCalled()
  })

  it('datos incompletos, ilegibles o con una fecha imposible o pasada: 400 sin escribir', async () => {
    for (const cuerpo of ['no es json', {}, { ...valido, unidades: [] }, { ...valido, nombre: 'x' }, { ...valido, fechaExamen: '2020-01-01' }, { ...valido, fechaExamen: '2099-02-31' }]) {
      expect((await POST(pedido(cuerpo))).status).toBe(400)
    }
    expect(crearMateriaPersonal).not.toHaveBeenCalled()
  })

  it('temas o nombres desmedidos: 400 sin escribir; lo de un programa largo pasa', async () => {
    const tema = (n: number) => ({ name: `T${n}` })
    const demasiados = Array.from({ length: 501 }, (_, i) => tema(i))
    const repartidos = Array.from({ length: 6 }, (_, u) => ({ name: `U${u}`, topics: Array.from({ length: 100 }, (_, i) => tema(i)) }))
    for (const unidades of [
      [{ name: 'U', topics: demasiados }],
      repartidos,
      [{ name: 'x'.repeat(301), topics: [tema(1)] }],
      [{ name: 'U', topics: [{ name: 'x'.repeat(301) }] }],
    ]) {
      expect((await POST(pedido({ ...valido, unidades }))).status).toBe(400)
    }
    expect(crearMateriaPersonal).not.toHaveBeenCalled()
    const largo = [{ name: 'U', topics: Array.from({ length: 220 }, (_, i) => tema(i)) }]
    expect((await POST(pedido({ ...valido, unidades: largo }))).status).toBe(200)
  })

  it('sin la migración: 409 y no se crea nada', async () => {
    leerAutodidacta.mockResolvedValue({ disponible: false })
    expect((await POST(pedido(valido))).status).toBe(409)
    expect(crearMateriaPersonal).not.toHaveBeenCalled()
  })

  it('camino feliz: crea la materia del id de la sesión (un userId del cuerpo no cuenta) y actualiza el contexto', async () => {
    const res = await POST(pedido({ ...valido, userId: 'otra-persona' }))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ id: 12 })
    expect(crearMateriaPersonal.mock.calls[0][0]).toBe('alumna-1')
    expect(escribirContextoDelAlumno).toHaveBeenCalledWith('alumna-1')
  })

  it('CQ2 · pide el tope de 5 al crear; con el tope lleno: 409 con tope: true, sin tocar el contexto', async () => {
    await POST(pedido(valido))
    expect(crearMateriaPersonal).toHaveBeenCalledWith('alumna-1', expect.anything(), { conTope: 5 })
    escribirContextoDelAlumno.mockClear()
    crearMateriaPersonal.mockResolvedValue('tope')
    const res = await POST(pedido(valido))
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: AUTODIDACTA.topeDeMaterias, tope: true })
    expect(escribirContextoDelAlumno).not.toHaveBeenCalled()
  })

  it('la escritura falla: 500 y se informa', async () => {
    crearMateriaPersonal.mockRejectedValue(new Error('x'))
    expect((await POST(pedido(valido))).status).toBe(500)
    expect(captureRouteFailure).toHaveBeenCalledOnce()
  })
})
