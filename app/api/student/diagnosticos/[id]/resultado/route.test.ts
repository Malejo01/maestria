import { beforeEach, describe, expect, it, vi } from 'vitest'

/** AO2 · GET del resultado del diagnóstico del alumno: abierto no manda nada; lo de otro, 404. */
const m = vi.hoisted(() => ({ getViewer: vi.fn(), leer: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer: m.getViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/diagnostico-alumno-server', () => ({ leerResultadoParaElAlumno: m.leer }))

import { GET } from './route'

const pedir = (id: string) => GET(new Request(`http://x/api/student/diagnosticos/${id}/resultado`), { params: Promise.resolve({ id }) })

beforeEach(() => {
  vi.clearAllMocks()
  m.getViewer.mockResolvedValue({ id: 'alumno-1', isGuest: false })
})

describe('AO2 · /api/student/diagnosticos/[id]/resultado', () => {
  it('sin sesión: 401', async () => {
    m.getViewer.mockResolvedValue(null)
    expect((await pedir('5')).status).toBe(401)
    expect(m.leer).not.toHaveBeenCalled()
  })

  it('id inválido: 400', async () => {
    expect((await pedir('abc')).status).toBe(400)
  })

  it('abierto: la respuesta es exactamente { cerrado: false }, sin temas, puntajes ni nada derivado', async () => {
    m.leer.mockResolvedValue({ estado: 'abierto' })
    const r = await pedir('5')
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ cerrado: false })
  })

  it('cerrado: temas bien y a reforzar y lo practicable, sin nota ni porcentaje', async () => {
    m.leer.mockResolvedValue({
      estado: 'cerrado',
      bien: [{ temaId: 't1', nombre: 'Fracciones' }],
      aReforzar: [{ temaId: 't2', nombre: 'Ecuaciones' }],
      practicables: [{ id: 't2', name: 'Ecuaciones' }],
    })
    const cuerpo = await (await pedir('5')).json()
    expect(cuerpo.cerrado).toBe(true)
    expect(cuerpo.bien).toHaveLength(1)
    expect(cuerpo.aReforzar).toHaveLength(1)
    expect(cuerpo).not.toHaveProperty('estado')
    expect(JSON.stringify(cuerpo)).not.toMatch(/nota|puntaje|porcentaje|total|score|%/i)
  })

  it('el de otro alumno: 404, y se lee con el id del viewer (nunca uno del pedido)', async () => {
    m.leer.mockResolvedValue({ estado: 'no_es_tuyo' })
    const r = await pedir('5')
    expect(r.status).toBe(404)
    expect(m.leer).toHaveBeenCalledWith('alumno-1', 5)
  })

  it('un invitado también lo lee, con su propio id', async () => {
    m.getViewer.mockResolvedValue({ id: 'guest-9', isGuest: true })
    m.leer.mockResolvedValue({ estado: 'abierto' })
    expect((await pedir('5')).status).toBe(200)
    expect(m.leer).toHaveBeenCalledWith('guest-9', 5)
  })

  it('si la base falla: 500 sin detalles', async () => {
    m.leer.mockRejectedValue(new Error('boom'))
    const r = await pedir('5')
    expect(r.status).toBe(500)
    expect(JSON.stringify(await r.json())).not.toContain('boom')
  })
})
