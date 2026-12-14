import { ERRORES_API } from '@/lib/textos'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS302 · el diagnóstico impreso (lleva las respuestas correctas y lo que se marcó de un alumno):
 * sin docente 403; pedido inválido 400; un cuestionario ajeno da la misma 404 que uno inexistente
 * en GET y POST; la carga se valida contra la cantidad de preguntas; camino feliz con el id de la docente.
 */
const m = vi.hoisted(() => ({
  docente: { id: 'docente-1' } as { id: string } | null,
  datos: { preguntas: [] } as unknown,
  cantidad: 3 as number | null,
  guardada: true,
  lanza: null as unknown,
  leer: vi.fn(),
  leerGrupo: vi.fn(),
  guardar: vi.fn(),
  cantidadDe: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => m.docente) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/fichas-server', () => ({ faltaLa027: (e: unknown) => (e as { code?: string })?.code === '42P01' }))
vi.mock('@/lib/diagnostico-impreso-server', () => ({
  leerParaImprimir: m.leer,
  leerParaImprimirGrupo: m.leerGrupo,
  guardarCarga: m.guardar,
  cantidadDePreguntas: m.cantidadDe,
}))

import { GET, POST } from './route'

const params = (quizId: string) => ({ params: Promise.resolve({ quizId }) })
const leer = (quizId: string, q: string) => GET(new Request(`http://x.test/api/x${q}`), params(quizId))
const cargar = (quizId: string, cuerpo: unknown) =>
  POST(new Request('http://x.test/api/x', { method: 'POST', body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) }), params(quizId))

beforeEach(() => {
  m.docente = { id: 'docente-1' }
  m.datos = { preguntas: [] }
  m.cantidad = 3
  m.guardada = true
  m.lanza = null
  const lee = async () => {
    if (m.lanza) throw m.lanza
    return m.datos
  }
  m.leer.mockReset().mockImplementation(lee)
  m.leerGrupo.mockReset().mockImplementation(lee)
  m.cantidadDe.mockReset().mockImplementation(async () => {
    if (m.lanza) throw m.lanza
    return m.cantidad
  })
  m.guardar.mockReset().mockImplementation(async () => m.guardada)
})

describe('GET /api/teacher/diagnosticos/impreso/[quizId]', () => {
  it('sin docente: 403 y no lee', async () => {
    m.docente = null
    expect((await leer('4', '?alumno=u1')).status).toBe(403)
    expect(m.leer).not.toHaveBeenCalled()
  })

  it.each([
    ['sin alumno ni grupo', '4', ''],
    ['id del cuestionario no numérico', 'abc', '?alumno=u1'],
    ['id del cuestionario con decimales', '1.5', '?alumno=u1'],
    ['invitación inválida', '4', '?invitacion=0'],
    ['grupo inválido', '4', '?grupo=-2'],
  ])('%s: 400', async (_n, id, q) => {
    expect((await leer(id, q)).status).toBe(400)
    expect(m.leer).not.toHaveBeenCalled()
    expect(m.leerGrupo).not.toHaveBeenCalled()
  })

  it('cuestionario ajeno o inexistente: la misma 404', async () => {
    m.datos = null
    const res = await leer('4', '?alumno=u1')
    expect(res.status).toBe(404)
    expect((await res.json()).error).toBe(ERRORES_API.eseCuestionarioNoEsDeEste)
  })

  it('camino feliz por alumno: lee con el id de la docente', async () => {
    const res = await leer('4', '?alumno=u1')
    expect(res.status).toBe(200)
    expect(m.leer).toHaveBeenCalledWith('docente-1', 4, { userId: 'u1' })
  })

  it('camino feliz por grupo: usa la hoja del grupo', async () => {
    expect((await leer('4', '?grupo=9')).status).toBe(200)
    expect(m.leerGrupo).toHaveBeenCalledWith('docente-1', 4, 9)
    expect(m.leer).not.toHaveBeenCalled()
  })

  it('sin la migración 027: 409; otro error: 500', async () => {
    m.lanza = Object.assign(new Error('x'), { code: '42P01' })
    expect((await leer('4', '?alumno=u1')).status).toBe(409)
    m.lanza = new Error('boom')
    expect((await leer('4', '?alumno=u1')).status).toBe(500)
  })
})

describe('POST /api/teacher/diagnosticos/impreso/[quizId]', () => {
  it('sin docente: 403 y no escribe', async () => {
    m.docente = null
    expect((await cargar('4', { alumno: 'u1', respuestas: {} })).status).toBe(403)
    expect(m.guardar).not.toHaveBeenCalled()
  })

  it.each([
    ['cuerpo roto', 'no es json'],
    ['sin destino', { respuestas: {} }],
    ['sin respuestas', { alumno: 'u1' }],
    ['invitación con decimales', { invitacion: 1.5, respuestas: {} }],
  ])('%s: 400 y no escribe', async (_n, cuerpo) => {
    expect((await cargar('4', cuerpo)).status).toBe(400)
    expect(m.guardar).not.toHaveBeenCalled()
  })

  it('cuestionario que no es de la docente: 404 y no escribe', async () => {
    m.cantidad = null
    const res = await cargar('4', { alumno: 'u1', respuestas: {} })
    expect(res.status).toBe(404)
    expect((await res.json()).error).toBe(ERRORES_API.eseCuestionarioNoEsTuyo)
    expect(m.guardar).not.toHaveBeenCalled()
  })

  it.each([
    ['pregunta que no existe', { '3': 'bien' }],
    ['marca inventada', { '0': 'quizás' }],
    ['clave que no es un número', { x: 'bien' }],
  ])('carga inválida (%s): 400 y no escribe', async (_n, respuestas) => {
    expect((await cargar('4', { alumno: 'u1', respuestas })).status).toBe(400)
    expect(m.guardar).not.toHaveBeenCalled()
  })

  it('alumno que no es de este cuestionario: 404', async () => {
    m.guardada = false
    expect((await cargar('4', { alumno: 'u1', respuestas: { '0': 'bien' } })).status).toBe(404)
  })

  it('camino feliz: completa con «sin responder» y guarda con el id de la docente', async () => {
    const res = await cargar('4', { alumno: 'u1', respuestas: { '0': 'bien', '1': 'mal' } })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
    expect(m.guardar).toHaveBeenCalledWith('docente-1', 4, { userId: 'u1' }, { '0': 'bien', '1': 'mal', '2': 'sin_responder' })
  })
})
