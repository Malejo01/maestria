import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  getTeacherViewer: vi.fn(),
  bloqueoIndividual: vi.fn(),
  resumenDelPlan: vi.fn(),
  diagnosticoDisponible: vi.fn(),
  tieneLa053: vi.fn(),
  proponerDelDiagnostico: vi.fn(),
  crearReparto: vi.fn(),
  ultimoReparto: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: m.getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/planes-server', () => ({ bloqueoIndividual: m.bloqueoIndividual, resumenDelPlan: m.resumenDelPlan }))
vi.mock('@/lib/diagnostico-server', () => ({ diagnosticoDisponible: m.diagnosticoDisponible }))
vi.mock('@/lib/reparto-practica-server', () => ({
  crearReparto: m.crearReparto,
  proponerDelDiagnostico: m.proponerDelDiagnostico,
  tieneLa053: m.tieneLa053,
  ultimoReparto: m.ultimoReparto,
}))

import { NextResponse } from 'next/server'
import { REPARTO } from '@/lib/textos'
import type { PropuestaDeReparto } from '@/lib/reparto-practica'
import { GET, POST } from './route'

const practica = (clave: string, userIds: string[], temas = [{ id: `${clave}-t1`, nombre: 'Tema', alumnos: userIds.length }]) => ({
  clave,
  unidadId: clave,
  unidad: `Unidad ${clave}`,
  temas,
  alumnos: userIds.map((userId) => ({ userId, nombre: userId, temasFlojos: temas.map((t) => ({ id: t.id, nombre: t.nombre })) })),
})
const propuesta = (practicas: ReturnType<typeof practica>[]): PropuestaDeReparto => ({ practicas, sinPractica: [], noRindieron: [] })

const params = { params: Promise.resolve({ id: '3' }) }
const get = (query = '?diagnosticoId=12') => GET(new Request(`http://x/api/teacher/grupos/3/reparto${query}`), params)
const post = (cuerpo: unknown = { diagnosticoId: 12 }) =>
  POST(new Request('http://x', { method: 'POST', body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) }), params)

beforeEach(() => {
  vi.clearAllMocks()
  m.getTeacherViewer.mockResolvedValue({ id: 'docente-a', email: 'a@example.com' })
  m.bloqueoIndividual.mockResolvedValue(null)
  m.resumenDelPlan.mockResolvedValue({ estado: 'activo', cuestionarios: 0, topeCuestionarios: 10 })
  m.diagnosticoDisponible.mockResolvedValue(true)
  m.tieneLa053.mockResolvedValue(true)
  m.proponerDelDiagnostico.mockResolvedValue({ grupo: {}, propuesta: propuesta([practica('u1', ['ana', 'beto']), practica('u2', ['ana'])]) })
  m.ultimoReparto.mockResolvedValue(null)
  m.crearReparto.mockResolvedValue(41)
})

describe('GET /api/teacher/grupos/[id]/reparto (vista previa)', () => {
  it('sin docente: 403 y no consulta nada', async () => {
    m.getTeacherViewer.mockResolvedValue(null)
    expect((await get()).status).toBe(403)
    expect(m.proponerDelDiagnostico).not.toHaveBeenCalled()
  })

  it.each(['', '?diagnosticoId=abc', '?diagnosticoId=0', '?diagnosticoId=-2'])('pedido inválido %j: 400', async (q) => {
    expect((await get(q)).status).toBe(400)
  })

  it('sin la 053 (o sin la 027): disponible false y no arma nada (la válvula)', async () => {
    m.tieneLa053.mockResolvedValue(false)
    expect(await (await get()).json()).toEqual({ disponible: false })
    m.tieneLa053.mockResolvedValue(true)
    m.diagnosticoDisponible.mockResolvedValue(false)
    expect(await (await get()).json()).toEqual({ disponible: false })
    expect(m.proponerDelDiagnostico).not.toHaveBeenCalled()
  })

  it('grupo o diagnóstico ajeno: 404, con SU id de docente', async () => {
    m.proponerDelDiagnostico.mockResolvedValue(null)
    expect((await get()).status).toBe(404)
    expect(m.proponerDelDiagnostico).toHaveBeenCalledWith('docente-a', 3, 12)
  })

  it('devuelve la propuesta, cuántos cuestionarios gasta y cuántos le quedan', async () => {
    const cuerpo = await (await get()).json()
    expect(cuerpo).toMatchObject({ disponible: true, permitido: true, necesarios: 2, quedan: 10, reparto: null })
    expect(cuerpo.propuesta.practicas).toHaveLength(2)
  })

  it('plan Aula (bloqueoIndividual da respuesta): permitido false, igual muestra la propuesta', async () => {
    m.bloqueoIndividual.mockResolvedValue(NextResponse.json({ error: 'x' }, { status: 402 }))
    const cuerpo = await (await get()).json()
    expect(cuerpo.permitido).toBe(false)
    expect(cuerpo.disponible).toBe(true)
  })

  it('plan sin tope: quedan null', async () => {
    m.resumenDelPlan.mockResolvedValue({ estado: 'activo', cuestionarios: null, topeCuestionarios: 0 })
    expect((await (await get()).json()).quedan).toBeNull()
  })

  it('trae el último reparto en pie, para retomar', async () => {
    m.ultimoReparto.mockResolvedValue({ id: 41 })
    expect((await (await get()).json()).reparto).toEqual({ id: 41 })
    expect(m.ultimoReparto).toHaveBeenCalledWith('docente-a', 3, 12)
  })

  it('una propuesta vacía (nadie flojo): 0 necesarios', async () => {
    m.proponerDelDiagnostico.mockResolvedValue({ grupo: {}, propuesta: propuesta([]) })
    expect((await (await get()).json()).necesarios).toBe(0)
  })
})

describe('POST /api/teacher/grupos/[id]/reparto (confirmar)', () => {
  it('sin docente: 403', async () => {
    m.getTeacherViewer.mockResolvedValue(null)
    expect((await post()).status).toBe(403)
    expect(m.crearReparto).not.toHaveBeenCalled()
  })

  it.each([[{}], [{ diagnosticoId: 'x' }], [{ diagnosticoId: 0 }], [{ diagnosticoId: 1, excluidos: [''] }], ['no es json']])('pedido inválido %j: 400', async (c) => {
    expect((await post(c)).status).toBe(400)
    expect(m.crearReparto).not.toHaveBeenCalled()
  })

  it('sin la 053: 409 con el texto y no guarda', async () => {
    m.tieneLa053.mockResolvedValue(false)
    const res = await post()
    expect(res.status).toBe(409)
    expect((await res.json()).error).toBe(REPARTO.sinActualizar)
    expect(m.crearReparto).not.toHaveBeenCalled()
  })

  it('plan Aula: 402 y no guarda (ni arma la propuesta)', async () => {
    m.bloqueoIndividual.mockResolvedValue(NextResponse.json({ error: 'solo_particular' }, { status: 402 }))
    expect((await post()).status).toBe(402)
    expect(m.proponerDelDiagnostico).not.toHaveBeenCalled()
    expect(m.crearReparto).not.toHaveBeenCalled()
  })

  it('YA HAY UN REPARTO EN PIE para ese diagnóstico: 409 con su texto y no guarda otro', async () => {
    m.ultimoReparto.mockResolvedValue({ id: 40 })
    const res = await post()
    expect(res.status).toBe(409)
    expect((await res.json()).error).toBe(REPARTO.errores.yaHayReparto)
    expect(m.ultimoReparto).toHaveBeenCalledWith('docente-a', 3, 12)
    expect(m.crearReparto).not.toHaveBeenCalled()
  })

  it('grupo o diagnóstico ajeno: 404 y no guarda', async () => {
    m.proponerDelDiagnostico.mockResolvedValue(null)
    expect((await post()).status).toBe(404)
    expect(m.proponerDelDiagnostico).toHaveBeenCalledWith('docente-a', 3, 12)
    expect(m.crearReparto).not.toHaveBeenCalled()
  })

  it('guarda el reparto: una práctica por unidad con sus alumnos (la propuesta se vuelve a armar en el servidor)', async () => {
    const res = await post()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ repartoId: 41, practicas: 2, alumnos: 2 })
    const llamada = m.crearReparto.mock.calls[0][0]
    expect(llamada).toMatchObject({ teacherId: 'docente-a', classroomId: 3, diagnosticoId: 12 })
    expect(llamada.propuesta.practicas.map((p: { clave: string }) => p.clave)).toEqual(['u1', 'u2'])
  })

  it('destildar a un alumno lo saca de todas las prácticas', async () => {
    await post({ diagnosticoId: 12, excluidos: ['beto'] })
    const alumnos = m.crearReparto.mock.calls[0][0].propuesta.practicas.map((p: { alumnos: { userId: string }[] }) => p.alumnos.map((a) => a.userId))
    expect(alumnos).toEqual([['ana'], ['ana']])
  })

  it('destildar a todos: 400 «sin prácticas» y no guarda', async () => {
    const res = await post({ diagnosticoId: 12, excluidos: ['ana', 'beto'] })
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe(REPARTO.errores.sinPracticas)
    expect(m.crearReparto).not.toHaveBeenCalled()
  })

  it('una propuesta sin prácticas (nadie flojo): 400', async () => {
    m.proponerDelDiagnostico.mockResolvedValue({ grupo: {}, propuesta: propuesta([]) })
    expect((await post()).status).toBe(400)
    expect(m.crearReparto).not.toHaveBeenCalled()
  })

  it('una unidad sin temas con los que armar un cuestionario se descarta', async () => {
    m.proponerDelDiagnostico.mockResolvedValue({ grupo: {}, propuesta: propuesta([practica('u1', ['ana'], []), practica('u2', ['ana'])]) })
    const res = await post()
    expect((await res.json()).practicas).toBe(1)
  })

  it('NO ENTRAN todas (necesita 2, queda 1): 409 con los números y no guarda NADA a medias', async () => {
    m.resumenDelPlan.mockResolvedValue({ estado: 'activo', cuestionarios: 9, topeCuestionarios: 10 })
    const res = await post()
    expect(res.status).toBe(409)
    expect(await res.json()).toMatchObject({ error: REPARTO.errores.noEntran(2, 1), necesarios: 2, quedan: 1 })
    expect(m.crearReparto).not.toHaveBeenCalled()
  })

  it('el borde: entran justo (necesita 2, quedan 2)', async () => {
    m.resumenDelPlan.mockResolvedValue({ estado: 'activo', cuestionarios: 8, topeCuestionarios: 10 })
    expect((await post()).status).toBe(200)
  })

  it('plan vencido: queda 0 y no entra ninguna', async () => {
    m.resumenDelPlan.mockResolvedValue({ estado: 'vencido', cuestionarios: 0, topeCuestionarios: 10 })
    expect((await post()).status).toBe(409)
    expect(m.crearReparto).not.toHaveBeenCalled()
  })

  it('destildar hasta que entren: de 2 prácticas a 1 con 1 cupo', async () => {
    m.resumenDelPlan.mockResolvedValue({ estado: 'activo', cuestionarios: 9, topeCuestionarios: 10 })
    m.proponerDelDiagnostico.mockResolvedValue({ grupo: {}, propuesta: propuesta([practica('u1', ['beto']), practica('u2', ['ana'])]) })
    expect((await post({ diagnosticoId: 12, excluidos: ['ana'] })).status).toBe(200)
  })

  it('sin tope de plan: siempre entran', async () => {
    m.resumenDelPlan.mockResolvedValue({ estado: 'activo', cuestionarios: null, topeCuestionarios: 0 })
    expect((await post()).status).toBe(200)
  })

  it('un error al guardar: 500', async () => {
    m.crearReparto.mockRejectedValue(new Error('boom'))
    expect((await post()).status).toBe(500)
  })
})
