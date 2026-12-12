import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS302b · marcar los temas que le cuestan al alumno: sin docente 403, pedido inválido 400, alumno ajeno 404 (la misma que inexistente), ficha no disponible 409, camino feliz. */
const m = vi.hoisted(() => ({
  docente: { id: 'docente-1' } as { id: string } | null,
  leida: { disponible: true, nombre: 'Camila R.', ficha: { temasDificiles: ['Fracciones'] } } as unknown,
  grupo: { materiaId: 3 } as unknown,
  lanza: null as unknown,
  leer: vi.fn(),
  guardar: vi.fn(),
  sumar: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => m.docente) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/diagnostico-server', () => ({ grupoDe: vi.fn(async () => m.grupo), temasDificilesDe: vi.fn(async () => ({ materiaId: 3 })) }))
vi.mock('@/lib/fichas-server', () => ({
  faltaLa027: (e: unknown) => (e as { code?: string })?.code === '42P01',
  leerFicha: m.leer,
  guardarFicha: m.guardar,
}))
vi.mock('@/lib/fichas', () => ({ sumarTemasDificiles: m.sumar }))

import { POST } from './route'

const pedir = (c: unknown) => POST(new Request('http://x.test/api', { method: 'POST', body: typeof c === 'string' ? c : JSON.stringify(c) }))

beforeEach(() => {
  m.docente = { id: 'docente-1' }
  m.leida = { disponible: true, nombre: 'Camila R.', ficha: { temasDificiles: ['Fracciones'] } }
  m.grupo = { materiaId: 3 }
  m.lanza = null
  m.leer.mockReset().mockImplementation(async () => {
    if (m.lanza) throw m.lanza
    return m.leida
  })
  m.guardar.mockReset().mockResolvedValue(true)
  m.sumar.mockReset().mockImplementation((f: { temasDificiles: string[] }, _id: number, t: string[]) => ({ ...f, temasDificiles: [...f.temasDificiles, ...t] }))
})

describe('POST /api/teacher/diagnosticos/marcar-temas', () => {
  it('sin docente: 403 y no escribe', async () => {
    m.docente = null
    expect((await pedir({ alumno: 'u1', temas: ['a'] })).status).toBe(403)
    expect(m.guardar).not.toHaveBeenCalled()
  })

  it.each([
    ['cuerpo roto', 'no es json'],
    ['sin destino', { temas: ['a'] }],
    ['sin temas', { alumno: 'u1', temas: [] }],
    ['temas vacíos', { alumno: 'u1', temas: [''] }],
    ['más de 200 temas', { alumno: 'u1', temas: Array.from({ length: 201 }, (_, i) => `t${i}`) }],
    ['invitación inválida', { invitacion: 0, temas: ['a'] }],
  ])('%s: 400 y no escribe', async (_n, c) => {
    expect((await pedir(c)).status).toBe(400)
    expect(m.leer).not.toHaveBeenCalled()
    expect(m.guardar).not.toHaveBeenCalled()
  })

  it('alumno ajeno o inexistente: 404 sin escribir', async () => {
    m.leida = null
    const res = await pedir({ alumno: 'u1', temas: ['a'] })
    expect(res.status).toBe(404)
    expect((await res.json()).error).toBe('Ese alumno no está en tus grupos')
    expect(m.guardar).not.toHaveBeenCalled()
  })

  it('el alumno no está en un grupo de la docente para esa materia: la misma 404', async () => {
    m.grupo = null
    expect((await pedir({ alumno: 'u1', temas: ['a'] })).status).toBe(404)
    expect(m.guardar).not.toHaveBeenCalled()
  })

  it('ficha no disponible (sin la 027): 409', async () => {
    m.leida = { disponible: false }
    expect((await pedir({ alumno: 'u1', temas: ['a'] })).status).toBe(409)
    m.lanza = Object.assign(new Error('x'), { code: '42P01' })
    expect((await pedir({ alumno: 'u1', temas: ['a'] })).status).toBe(409)
  })

  it('camino feliz: suma los temas a los que ya tenía y guarda con el id de la docente', async () => {
    const res = await pedir({ alumno: 'u1', temas: ['Decimales'] })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ temasDificiles: ['Fracciones', 'Decimales'] })
    expect(m.leer).toHaveBeenCalledWith('docente-1', { userId: 'u1' })
    expect(m.guardar).toHaveBeenCalledWith('docente-1', { userId: 'u1' }, 'Camila R.', expect.anything())
  })

  it('otro error: 500', async () => {
    m.lanza = new Error('boom')
    expect((await pedir({ alumno: 'u1', temas: ['a'] })).status).toBe(500)
  })
})

describe('POST /api/teacher/diagnosticos/marcar-temas · LS404', () => {
  it('un tema con un carácter de control, de sólo espacios o de más de 200 caracteres: 400 y no escribe', async () => {
    for (const tema of ['Frac\u0000ciones', 'Frac\nciones', '   ', 'a'.repeat(201), 5]) {
      expect((await pedir({ alumno: 'u1', temas: [tema] })).status, JSON.stringify(tema)).toBe(400)
    }
    expect(m.guardar).not.toHaveBeenCalled()
  })
  it('un tema normal, con espacios en los bordes, llega recortado', async () => {
    expect((await pedir({ alumno: 'u1', temas: ['  Fracciones equivalentes '] })).status).toBe(200)
    expect(m.sumar.mock.calls[0][2]).toEqual(['Fracciones equivalentes'])
  })
})

