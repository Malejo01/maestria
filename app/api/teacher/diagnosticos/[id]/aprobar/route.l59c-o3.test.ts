/** L59 · O3: aprobar un diagnóstico con un plan pago pasado de cupo. Datos ficticios. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ sql: vi.fn(), leer: vi.fn(), resumen: vi.fn(), con052: vi.fn(), crear: vi.fn(), crudos: vi.fn(), pendientes: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'doc', email: null }) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaMandar: async () => null, resumenDelPlan: m.resumen }))
vi.mock('@/lib/destinatarios-server', () => ({ tieneLa052: m.con052, crearTareaParaAlumnos: m.crear }))
vi.mock('@/lib/alumnos-docente-server', async (o) => ({ ...(await o<typeof import('@/lib/alumnos-docente-server')>()), lugaresCrudos: m.crudos }))
vi.mock('@/lib/invitaciones-pendientes-server', () => ({ pendientesDelGrupo: m.pendientes }))
vi.mock('@/lib/plan-del-curso-server', () => ({ cursosSinPlan: async () => ({ materias: [], grupos: [] }) }))
vi.mock('@/lib/hitos-server', () => ({ marcarHitoDespues: vi.fn() }))
vi.mock('@/lib/diagnostico-server', async (o) => ({ ...(await o<typeof import('@/lib/diagnostico-server')>()), leerDiagnostico: m.leer }))

import { FUERA_DEL_CUPO } from '@/lib/textos'
import { POST } from './route'

const alumno = (userId: string, grupoId: number, dia: number) => ({ userId, nombre: userId, grupoId, seSumoEl: `2026-11-0${dia}T00:00:00Z`, ejemplo: false })
const insertados = () => m.sql.mock.calls.filter((c) => (c[0] as string[]).join('?').includes('INSERT INTO classroom_assignments'))
const aprobar = () => POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ quizId: 8 }) }), { params: Promise.resolve({ id: '5' }) })
const conPlan = (cupo: number) => m.resumen.mockResolvedValue({ estado: 'activo', tipo: 'particular', cupo, alumnos: 9, alumnosPorCurso: 35 })

beforeEach(() => {
  vi.clearAllMocks()
  m.leer.mockResolvedValue({ id: 5, classroomId: 3, destinatario: null })
  m.con052.mockResolvedValue(true)
  m.crear.mockResolvedValue({ ok: true, assignmentId: 1 })
  m.pendientes.mockResolvedValue([])
  // «vieja» llegó primero: con cupo 1 entra ella y «nueva» queda afuera.
  m.crudos.mockResolvedValue([[alumno('vieja', 3, 1), alumno('nueva', 3, 2)], [], []])
  conPlan(1)
  m.sql.mockImplementation(async (partes: string[]) => {
    const t = partes.join('?')
    if (t.includes('SELECT status FROM teacher_quizzes')) return [{ status: 'saved' }]
    if (t.includes('COUNT(*)::int AS total')) return [{ total: 0, vencidas: 0 }]
    if (t.includes('INSERT INTO classroom_assignments')) return [{ id: 1 }]
    return []
  })
})

describe('aprobar un diagnóstico con gente fuera del cupo', () => {
  it('va solo a los de adentro y dice cuántos quedaron afuera', async () => {
    const res = await aprobar()
    expect(await res.json()).toEqual({ ok: true, resultado: 'asignado', fueraDelCupo: 1 })
    expect(m.crear.mock.calls[0][3]).toEqual([{ userId: 'vieja' }])
    expect(insertados()).toHaveLength(0)
  })

  it('sin nadie adentro: 409 y no se asigna nada', async () => {
    m.crudos.mockResolvedValue([[alumno('vieja', 4, 1), alumno('nueva', 3, 2)], [], []])
    const res = await aprobar()
    expect(res.status).toBe(409)
    expect((await res.json()).error).toBe(FUERA_DEL_CUPO.nadie)
    expect(m.crear).not.toHaveBeenCalled()
    expect(insertados()).toHaveLength(0)
  })

  it('el individual de quien quedó afuera: 409', async () => {
    m.leer.mockResolvedValue({ id: 5, classroomId: 3, destinatario: { userId: 'nueva' } })
    expect((await aprobar()).status).toBe(409)
    expect(insertados()).toHaveLength(0)
  })

  it('el individual de quien tiene lugar se manda, sin aviso', async () => {
    m.leer.mockResolvedValue({ id: 5, classroomId: 3, destinatario: { userId: 'vieja' } })
    expect(await (await aprobar()).json()).toEqual({ ok: true, resultado: 'asignado' })
    expect(insertados()).toHaveLength(1)
  })

  it.each([
    ['sin la 052', () => m.con052.mockResolvedValue(false)],
    ['si entran todos', () => conPlan(9)],
  ])('%s: como antes, a todo el grupo y sin aviso', async (_n, preparar) => {
    preparar()
    expect(await (await aprobar()).json()).toEqual({ ok: true, resultado: 'asignado' })
    expect(insertados()).toHaveLength(1)
    expect(m.crear).not.toHaveBeenCalled()
  })
})
