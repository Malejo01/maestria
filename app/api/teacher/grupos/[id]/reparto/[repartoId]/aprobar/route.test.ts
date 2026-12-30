import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  getTeacherViewer: vi.fn(),
  bloqueoIndividual: vi.fn(),
  aprobarPractica: vi.fn(),
  leerReparto: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: m.getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/planes-server', () => ({ bloqueoIndividual: m.bloqueoIndividual, bloqueoParaMandar: vi.fn(async () => null) }))
vi.mock('@/lib/reparto-practica-server', () => ({ aprobarPractica: m.aprobarPractica, leerReparto: m.leerReparto }))

import { NextResponse } from 'next/server'
import { REPARTO } from '@/lib/textos'
import { POST } from './route'

const aprobar = (cuerpo: unknown = { practicaId: 8 }, repartoId = '41') =>
  POST(new Request('http://x', { method: 'POST', body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) }), {
    params: Promise.resolve({ id: '3', repartoId }),
  })

beforeEach(() => {
  vi.clearAllMocks()
  m.getTeacherViewer.mockResolvedValue({ id: 'docente-a', email: 'a@example.com' })
  m.bloqueoIndividual.mockResolvedValue(null)
  m.aprobarPractica.mockResolvedValue('mandada')
  m.leerReparto.mockResolvedValue({ id: 41, classroomId: 3 })
})

describe('POST …/reparto/[repartoId]/aprobar', () => {
  it('sin docente: 403', async () => {
    m.getTeacherViewer.mockResolvedValue(null)
    expect((await aprobar()).status).toBe(403)
    expect(m.aprobarPractica).not.toHaveBeenCalled()
  })

  it.each([[{}], [{ practicaId: 'x' }], [{ practicaId: 0 }], ['no es json']])('pedido inválido %j: 400', async (c) => {
    expect((await aprobar(c)).status).toBe(400)
    expect(m.aprobarPractica).not.toHaveBeenCalled()
  })

  it('reparto con id inválido: 400', async () => {
    expect((await aprobar({ practicaId: 8 }, 'abc')).status).toBe(400)
  })

  it('plan Aula: 402 y no manda nada', async () => {
    m.bloqueoIndividual.mockResolvedValue(NextResponse.json({ error: 'solo_particular' }, { status: 402 }))
    expect((await aprobar()).status).toBe(402)
    expect(m.aprobarPractica).not.toHaveBeenCalled()
  })

  it('reparto de otro docente: 404 y no aprueba (se lee con SU id)', async () => {
    m.leerReparto.mockResolvedValue(null)
    const res = await aprobar()
    expect(res.status).toBe(404)
    expect((await res.json()).error).toBe(REPARTO.errores.noEsTuya)
    expect(m.leerReparto).toHaveBeenCalledWith('docente-a', 41)
    expect(m.aprobarPractica).not.toHaveBeenCalled()
  })

  it('el [id] de la URL es de OTRO grupo que el del reparto: 404 y no aprueba', async () => {
    m.leerReparto.mockResolvedValue({ id: 41, classroomId: 99 })
    expect((await aprobar()).status).toBe(404)
    expect(m.aprobarPractica).not.toHaveBeenCalled()
  })

  it('aprueba con SU id de docente, el reparto y la práctica pedidos', async () => {
    const res = await aprobar()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, resultado: 'mandada' })
    expect(m.aprobarPractica).toHaveBeenCalledWith('docente-a', 41, 8)
  })

  it('repetirla: 200 con ya_mandada (no duplica)', async () => {
    m.aprobarPractica.mockResolvedValue('ya_mandada')
    const res = await aprobar()
    expect(res.status).toBe(200)
    expect((await res.json()).resultado).toBe('ya_mandada')
  })

  it.each([
    ['no_es_tuyo', 404, REPARTO.errores.noEsTuya],
    ['sin_generar', 409, REPARTO.errores.sinGenerar],
    ['sin_aprobar', 409, REPARTO.errores.sinAprobar],
    ['sin_alumnos', 409, REPARTO.errores.sinAlumnos],
    ['no_se_pudo', 409, REPARTO.errores.noSeMando],
  ])('%s: %i con su texto', async (resultado, estado, texto) => {
    m.aprobarPractica.mockResolvedValue(resultado)
    const res = await aprobar()
    expect(res.status).toBe(estado)
    expect((await res.json()).error).toBe(texto)
  })

  it('un error del servidor: 500', async () => {
    m.aprobarPractica.mockRejectedValue(new Error('boom'))
    expect((await aprobar()).status).toBe(500)
  })
})
