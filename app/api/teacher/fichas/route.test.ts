import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS302 · ficha del alumno (datos de un alumno de la docente): sin docente 403; sin destino 400;
 * un alumno ajeno da la misma 404 que uno inexistente (GET y PUT); el plan puede bloquear el PUT;
 * un cuerpo inválido da 400; el camino feliz guarda con el id de la docente.
 */
const m = vi.hoisted(() => ({
  docente: { id: 'docente-1', email: 'd@x.invalid' } as { id: string; email: string } | null,
  ficha: { nombre: 'Camila R.' } as unknown,
  guardada: true,
  bloqueo: null as Response | null,
  lanza: null as unknown,
  leer: vi.fn(),
  guardar: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => m.docente) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/planes-server', () => ({ bloqueoIndividual: vi.fn(async () => m.bloqueo) }))
vi.mock('@/lib/fichas-server', () => ({
  faltaLa027: (e: unknown) => (e as { code?: string })?.code === '42P01',
  leerFicha: m.leer,
  guardarFicha: m.guardar,
}))

import { GET, PUT } from './route'

const url = (q: string) => `http://x.test/api/teacher/fichas${q}`
const leer = (q: string) => GET(new Request(url(q)))
const guardar = (q: string, cuerpo: unknown) =>
  PUT(new Request(url(q), { method: 'PUT', body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) }))

beforeEach(() => {
  m.docente = { id: 'docente-1', email: 'd@x.invalid' }
  m.ficha = { nombre: 'Camila R.' }
  m.guardada = true
  m.bloqueo = null
  m.lanza = null
  m.leer.mockReset().mockImplementation(async () => {
    if (m.lanza) throw m.lanza
    return m.ficha
  })
  m.guardar.mockReset().mockImplementation(async () => {
    if (m.lanza) throw m.lanza
    return m.guardada
  })
})

describe('GET /api/teacher/fichas', () => {
  it('sin docente: 403 y no lee', async () => {
    m.docente = null
    expect((await leer('?alumno=u1')).status).toBe(403)
    expect(m.leer).not.toHaveBeenCalled()
  })

  it.each(['', '?alumno=', '?invitacion=0', '?invitacion=x', '?invitacion=1.5'])('destino %j: 400', async (q) => {
    expect((await leer(q)).status).toBe(400)
    expect(m.leer).not.toHaveBeenCalled()
  })

  it('alumno ajeno o inexistente: la misma 404', async () => {
    m.ficha = null
    const res = await leer('?alumno=u1')
    expect(res.status).toBe(404)
    expect((await res.json()).error).toBe('Ese alumno no está en tus grupos')
  })

  it('camino feliz: lee con el id de la docente (alumno o invitación)', async () => {
    expect(await (await leer('?alumno=u1')).json()).toEqual({ nombre: 'Camila R.' })
    expect(m.leer).toHaveBeenLastCalledWith('docente-1', { userId: 'u1' })
    await leer('?invitacion=7')
    expect(m.leer).toHaveBeenLastCalledWith('docente-1', { invitacionId: 7 })
  })

  it('falla la base: 500', async () => {
    m.lanza = new Error('boom')
    expect((await leer('?alumno=u1')).status).toBe(500)
  })
})

describe('PUT /api/teacher/fichas', () => {
  it('sin docente: 403 y no escribe', async () => {
    m.docente = null
    expect((await guardar('?alumno=u1', { nombre: 'Cami' })).status).toBe(403)
    expect(m.guardar).not.toHaveBeenCalled()
  })

  it('sin destino: 400', async () => {
    expect((await guardar('', { nombre: 'Cami' })).status).toBe(400)
    expect(m.guardar).not.toHaveBeenCalled()
  })

  it('plan que no incluye fichas: devuelve el bloqueo y no escribe', async () => {
    m.bloqueo = new Response(JSON.stringify({ error: 'plan' }), { status: 402 })
    expect((await guardar('?alumno=u1', { nombre: 'Cami' })).status).toBe(402)
    expect(m.guardar).not.toHaveBeenCalled()
  })

  it.each([
    ['cuerpo roto', 'no es json'],
    ['sin nombre', {}],
    ['nombre vacío', { nombre: '   ' }],
    ['edad fuera de rango', { nombre: 'Cami', edad: 200 }],
    ['fecha mal formada', { nombre: 'Cami', fechaExamen: '3/12/2026' }],
  ])('%s: 400 y no escribe', async (_n, cuerpo) => {
    expect((await guardar('?alumno=u1', cuerpo)).status).toBe(400)
    expect(m.guardar).not.toHaveBeenCalled()
  })

  it('alumno ajeno: la misma 404', async () => {
    m.guardada = false
    const res = await guardar('?alumno=u1', { nombre: 'Cami' })
    expect(res.status).toBe(404)
    expect((await res.json()).error).toBe('Ese alumno no está en tus grupos')
  })

  it('camino feliz: guarda con el id de la docente y el nombre aparte', async () => {
    const res = await guardar('?alumno=u1', { nombre: ' Cami ' })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
    const [docente, destino, nombre] = m.guardar.mock.calls[0]
    expect([docente, destino, nombre]).toEqual(['docente-1', { userId: 'u1' }, 'Cami'])
  })

  it('sin la migración 027: 409, no 500', async () => {
    m.lanza = Object.assign(new Error('x'), { code: '42P01' })
    expect((await guardar('?alumno=u1', { nombre: 'Cami' })).status).toBe(409)
  })
})
