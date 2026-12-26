import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS302b · preparar el grupo de la primera materia: sin docente 403; el plan puede bloquear (generar o crear grupos) sin escribir; materia inválida 400; materia ajena = inexistente (404); camino feliz con el id de la docente. */
const m = vi.hoisted(() => ({
  docente: { id: 'docente-1', email: 'd@x.invalid' } as { id: string; email: string } | null,
  bloqueoGenerar: null as Response | null,
  bloqueoGrupo: null as Response | null,
  asegurar: vi.fn(),
  abierto: vi.fn(),
  bloqueoLlamado: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => m.docente) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaGenerar: vi.fn(async () => m.bloqueoGenerar), bloqueoParaCrearGrupo: vi.fn(async () => { m.bloqueoLlamado(); return m.bloqueoGrupo }) }))
vi.mock('@/lib/onboarding-docente-server', () => ({ asegurarGrupoDe: m.asegurar, grupoAbiertoDe: m.abierto }))

import { POST } from './route'

const pedir = (c: unknown) => POST(new Request('http://x.test/api', { method: 'POST', body: typeof c === 'string' ? c : JSON.stringify(c) }))

beforeEach(() => {
  m.docente = { id: 'docente-1', email: 'd@x.invalid' }
  m.bloqueoGenerar = null
  m.bloqueoGrupo = null
  m.bloqueoLlamado.mockReset()
  m.abierto.mockReset().mockResolvedValue({ materia: { id: 3, subject_name: 'M' }, grupo: null })
  m.asegurar.mockReset().mockResolvedValue({ id: 5, codigo: 'ABC234' })
})

describe('POST /api/teacher/onboarding/grupo', () => {
  it('sin docente: 403 y no escribe', async () => {
    m.docente = null
    expect((await pedir({ teacherProgramId: 3 })).status).toBe(403)
    expect(m.asegurar).not.toHaveBeenCalled()
  })

  it('plan vencido: devuelve el bloqueo y no escribe', async () => {
    m.bloqueoGenerar = new Response('{}', { status: 402 })
    expect((await pedir({ teacherProgramId: 3 })).status).toBe(402)
    expect(m.asegurar).not.toHaveBeenCalled()
  })

  it('sin cupo de grupos: devuelve el bloqueo y no escribe', async () => {
    m.bloqueoGrupo = new Response('{}', { status: 402 })
    expect((await pedir({ teacherProgramId: 3 })).status).toBe(402)
    expect(m.asegurar).not.toHaveBeenCalled()
  })

  it('grupo existente con el cupo lleno: 200 con el grupo y sin mirar el cupo', async () => {
    m.bloqueoGrupo = new Response('{}', { status: 402 })
    m.abierto.mockResolvedValue({ materia: { id: 3, subject_name: 'M' }, grupo: { id: 7, nombre: 'M', codigo: 'XYZ234' } })
    const res = await pedir({ teacherProgramId: 3 })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ grupo: { id: 7, nombre: 'M', codigo: 'XYZ234' } })
    expect(m.bloqueoLlamado).not.toHaveBeenCalled()
    expect(m.asegurar).not.toHaveBeenCalled()
  })

  it.each([['cuerpo roto', 'no es json'], ['sin materia', {}], ['materia cero', { teacherProgramId: 0 }], ['materia con decimales', { teacherProgramId: 1.5 }], ['materia de texto', { teacherProgramId: 'x' }]])(
    '%s: 400 y no escribe',
    async (_n, c) => {
      expect((await pedir(c)).status).toBe(400)
      expect(m.asegurar).not.toHaveBeenCalled()
    },
  )

  it('materia ajena o inexistente: 404', async () => {
    m.abierto.mockResolvedValue({ materia: null, grupo: null })
    expect((await pedir({ teacherProgramId: 3 })).status).toBe(404)
  })

  it('camino feliz: asegura el grupo de la materia de la docente', async () => {
    const res = await pedir({ teacherProgramId: 3 })
    expect(await res.json()).toEqual({ grupo: { id: 5, codigo: 'ABC234' } })
    expect(m.asegurar).toHaveBeenCalledWith('docente-1', 3)
  })

  it('falla la base: 500', async () => {
    m.abierto.mockRejectedValue(new Error('boom'))
    expect((await pedir({ teacherProgramId: 3 })).status).toBe(500)
  })
})
