import { beforeEach, describe, expect, it, vi } from 'vitest'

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

import { PROGRAMA_PENDIENTE } from '@/lib/textos'
import { GET, POST } from './route'

const grupo = (unidades: unknown) => ({
  classroomId: 9,
  materiaId: 31,
  materia: 'Física',
  etiqueta: 'Física · 3.º',
  unidades,
})

const post = (cuerpo: unknown) => POST(new Request('http://x/api/teacher/diagnosticos', { method: 'POST', body: JSON.stringify(cuerpo) }))

beforeEach(() => {
  vi.clearAllMocks()
  m.getTeacherViewer.mockResolvedValue({ id: 'docente', email: 'd@example.com' })
  m.bloqueoParaGenerar.mockResolvedValue(null)
  m.bloqueoIndividual.mockResolvedValue(null)
  m.diagnosticoDisponible.mockResolvedValue(true)
  m.destinatarioDisponible.mockResolvedValue(true)
  m.temasDificilesDe.mockResolvedValue({ materiaId: 31, temas: [] })
  m.leerResultados.mockResolvedValue([])
  m.crearDiagnostico.mockResolvedValue(123)
})

describe('POST /api/teacher/diagnosticos (AE3) · materia sin programa', () => {
  it('de un grupo: 400 con el texto y no crea nada', async () => {
    m.grupoPropio.mockResolvedValue(grupo([]))
    const res = await post({ grupo: 9, modo: 'integral' })
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe(PROGRAMA_PENDIENTE.bloqueo.generar('Física'))
    expect(m.crearDiagnostico).not.toHaveBeenCalled()
  })

  it('de un grupo con programa: lo crea', async () => {
    m.grupoPropio.mockResolvedValue(grupo([{ id: 'u1' }]))
    const res = await post({ grupo: 9, modo: 'integral' })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ diagnosticoId: 123 })
  })

  it('de un alumno: 400 con el texto y no crea nada', async () => {
    m.grupoDe.mockResolvedValue(grupo([]))
    const res = await post({ alumno: 'beto', modo: 'por_unidad' })
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe(PROGRAMA_PENDIENTE.bloqueo.generar('Física'))
    expect(m.crearDiagnostico).not.toHaveBeenCalled()
  })

  it('de una invitación (alumno que todavía no entró): también 400', async () => {
    m.grupoDe.mockResolvedValue(grupo(null))
    const res = await post({ invitacion: 7, modo: 'por_unidad' })
    expect(res.status).toBe(400)
    expect(m.crearDiagnostico).not.toHaveBeenCalled()
  })

  it('de un alumno con programa: lo crea', async () => {
    m.grupoDe.mockResolvedValue(grupo([{ id: 'u1' }]))
    const res = await post({ alumno: 'beto', modo: 'por_unidad' })
    expect(res.status).toBe(200)
    expect(m.crearDiagnostico).toHaveBeenCalledOnce()
  })
})

describe('GET /api/teacher/diagnosticos (AE3) · no se bloquea', () => {
  it('con la materia sin programa devuelve la ficha igual (la UI explica el botón)', async () => {
    m.grupoDe.mockResolvedValue(grupo([]))
    const res = await GET(new Request('http://x/api/teacher/diagnosticos?alumno=beto'))
    expect(res.status).toBe(200)
    const cuerpo = await res.json()
    expect(cuerpo.disponible).toBe(true)
    expect(cuerpo.grupo.unidades).toEqual([])
  })
})
