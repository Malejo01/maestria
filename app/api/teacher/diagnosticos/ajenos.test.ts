import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Un docente no ve ni crea diagnósticos de grupos o alumnos de otro: las
 * funciones de lectura devuelven null cuando no son suyos y la ruta contesta
 * 404 sin crear ni leer resultados.
 */
const m = vi.hoisted(() => ({
  getTeacherViewer: vi.fn(),
  bloqueoIndividual: vi.fn(),
  bloqueoParaGenerar: vi.fn(),
  crearDiagnostico: vi.fn(),
  diagnosticoDisponible: vi.fn(),
  grupoDe: vi.fn(),
  temasDificilesDe: vi.fn(),
  leerResultados: vi.fn(),
  grupoPropio: vi.fn(),
  destinatarioDisponible: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: m.getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/planes-server', () => ({ bloqueoIndividual: m.bloqueoIndividual, bloqueoParaGenerar: m.bloqueoParaGenerar }))
vi.mock('@/lib/diagnostico-server', () => ({
  crearDiagnostico: m.crearDiagnostico,
  diagnosticoDisponible: m.diagnosticoDisponible,
  grupoDe: m.grupoDe,
  temasDificilesDe: m.temasDificilesDe,
}))
vi.mock('@/lib/diagnostico-resultados-server', () => ({ leerResultados: m.leerResultados }))
vi.mock('@/lib/diagnostico-grupo-server', () => ({ grupoPropio: m.grupoPropio }))
vi.mock('@/lib/destinatario-server', () => ({ destinatarioDisponible: m.destinatarioDisponible }))

import { GET, POST } from './route'

const post = (cuerpo: unknown) => POST(new Request('http://x/api/teacher/diagnosticos', { method: 'POST', body: JSON.stringify(cuerpo) }))

beforeEach(() => {
  vi.clearAllMocks()
  m.getTeacherViewer.mockResolvedValue({ id: 'docente-a', email: 'a@example.com' })
  m.bloqueoParaGenerar.mockResolvedValue(null)
  m.bloqueoIndividual.mockResolvedValue(null)
  m.diagnosticoDisponible.mockResolvedValue(true)
  m.destinatarioDisponible.mockResolvedValue(true)
  m.temasDificilesDe.mockResolvedValue({ materiaId: null, temas: [] })
  m.leerResultados.mockResolvedValue([])
})

describe('diagnósticos de otro docente', () => {
  it('POST de un grupo ajeno: 404, y grupoPropio se consultó con SU id', async () => {
    m.grupoPropio.mockResolvedValue(null)
    const res = await post({ grupo: 77, modo: 'integral' })
    expect(res.status).toBe(404)
    expect(m.grupoPropio).toHaveBeenCalledWith('docente-a', 77)
    expect(m.crearDiagnostico).not.toHaveBeenCalled()
  })

  it('POST de un alumno ajeno: 404 y no crea', async () => {
    m.grupoDe.mockResolvedValue(null)
    const res = await post({ alumno: 'otro', modo: 'por_unidad' })
    expect(res.status).toBe(404)
    expect(m.grupoDe.mock.calls[0][0]).toBe('docente-a')
    expect(m.crearDiagnostico).not.toHaveBeenCalled()
  })

  it('GET de un alumno ajeno: 404 y no lee resultados', async () => {
    m.grupoDe.mockResolvedValue(null)
    const res = await GET(new Request('http://x/api/teacher/diagnosticos?alumno=otro'))
    expect(res.status).toBe(404)
    expect(m.leerResultados).not.toHaveBeenCalled()
  })

  it('sin docente: 403 en GET y POST, sin tocar nada', async () => {
    m.getTeacherViewer.mockResolvedValue(null)
    expect((await GET(new Request('http://x/api/teacher/diagnosticos?alumno=x'))).status).toBe(403)
    expect((await post({ grupo: 1, modo: 'integral' })).status).toBe(403)
    expect(m.grupoPropio).not.toHaveBeenCalled()
    expect(m.crearDiagnostico).not.toHaveBeenCalled()
  })

  it('pedidos inválidos: sin destino ni grupo 400; modo inválido 400; GET sin alumno 400', async () => {
    expect((await post({ modo: 'integral' })).status).toBe(400)
    expect((await post({ grupo: 1, modo: 'otro' })).status).toBe(400)
    expect((await GET(new Request('http://x/api/teacher/diagnosticos'))).status).toBe(400)
    expect(m.crearDiagnostico).not.toHaveBeenCalled()
  })

  it('sin la migración 027: GET dice disponible:false y POST 409, sin crear', async () => {
    m.diagnosticoDisponible.mockResolvedValue(false)
    expect(await (await GET(new Request('http://x/api/teacher/diagnosticos?alumno=x'))).json()).toEqual({ disponible: false })
    expect((await post({ grupo: 1, modo: 'integral' })).status).toBe(409)
    expect(m.crearDiagnostico).not.toHaveBeenCalled()
  })

  it('sin la 028 (válvula): el individual da 409, el de grupo no la necesita', async () => {
    m.destinatarioDisponible.mockResolvedValue(false)
    expect((await post({ alumno: 'beto', modo: 'por_unidad' })).status).toBe(409)
    m.grupoPropio.mockResolvedValue({ classroomId: 1, materiaId: 2, materia: 'M', etiqueta: 'M', unidades: [{ id: 'u' }] })
    m.crearDiagnostico.mockResolvedValue(5)
    expect((await post({ grupo: 1, modo: 'integral' })).status).toBe(200)
  })
})
