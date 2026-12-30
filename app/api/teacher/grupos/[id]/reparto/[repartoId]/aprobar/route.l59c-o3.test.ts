/** L59 · O3: aprobar una práctica del reparto con un plan pago pasado de cupo. Datos ficticios. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ sql: vi.fn(), resumen: vi.fn(), con052: vi.fn(), crear: vi.fn(), crudos: vi.fn(), pendientes: vi.fn(), leer: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'doc', email: null }) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaMandar: async () => null, bloqueoIndividual: async () => null, resumenDelPlan: m.resumen }))
vi.mock('@/lib/destinatarios-server', () => ({ tieneLa052: m.con052, crearTareaParaAlumnos: m.crear }))
vi.mock('@/lib/alumnos-docente-server', async (o) => ({ ...(await o<typeof import('@/lib/alumnos-docente-server')>()), lugaresCrudos: m.crudos }))
vi.mock('@/lib/invitaciones-pendientes-server', () => ({ pendientesDelGrupo: m.pendientes }))
vi.mock('@/lib/plan-del-curso-server', () => ({ cursosSinPlan: async () => ({ materias: [], grupos: [] }) }))
vi.mock('@/lib/reparto-practica-server', async (o) => ({ ...(await o<typeof import('@/lib/reparto-practica-server')>()), leerReparto: m.leer }))

import { FUERA_DEL_CUPO } from '@/lib/textos'
import { POST } from './route'

const alumno = (userId: string, grupoId: number, dia: number) => ({ userId, nombre: userId, grupoId, seSumoEl: `2026-11-0${dia}T00:00:00Z`, ejemplo: false })
const aprobar = () => POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ practicaId: 8 }) }), { params: Promise.resolve({ id: '3', repartoId: '41' }) })
const conPlan = (cupo: number) => m.resumen.mockResolvedValue({ estado: 'activo', tipo: 'particular', cupo, alumnos: 9, alumnosPorCurso: 35 })
const marcadas = () => m.sql.mock.calls.filter((c) => (c[0] as string[]).join('?').includes('UPDATE reparto_practicas'))

beforeEach(() => {
  vi.clearAllMocks()
  m.leer.mockResolvedValue({ id: 41, classroomId: 3 })
  m.con052.mockResolvedValue(true)
  m.crear.mockResolvedValue({ ok: true, assignmentId: 1 })
  m.pendientes.mockResolvedValue([])
  m.crudos.mockResolvedValue([[alumno('vieja', 3, 1), alumno('nueva', 3, 2)], [], []])
  conPlan(1)
  m.sql.mockImplementation(async (partes: string[]) => {
    const t = partes.join('?')
    if (t.includes('FROM reparto_practicas p')) return [{ id: 8, user_ids: ['vieja', 'nueva'], teacher_quiz_id: 12, assignment_id: null, classroom_id: 3 }]
    if (t.includes('SELECT status FROM teacher_quizzes')) return [{ status: 'saved' }]
    if (t.includes('FROM classroom_members')) return [{ user_id: 'vieja' }, { user_id: 'nueva' }]
    return []
  })
})

describe('aprobar una práctica con gente fuera del cupo', () => {
  it('va solo a los de adentro y dice cuántos quedaron afuera', async () => {
    expect(await (await aprobar()).json()).toEqual({ ok: true, resultado: 'mandada', fueraDelCupo: 1 })
    expect(m.crear.mock.calls[0][3]).toEqual([{ userId: 'vieja' }])
  })

  it('sin nadie adentro: 409 y no se manda ni se marca', async () => {
    m.crudos.mockResolvedValue([[alumno('otra', 4, 1), alumno('vieja', 3, 2), alumno('nueva', 3, 3)], [], []])
    const res = await aprobar()
    expect(res.status).toBe(409)
    expect((await res.json()).error).toBe(FUERA_DEL_CUPO.nadie)
    expect(m.crear).not.toHaveBeenCalled()
    expect(marcadas()).toHaveLength(0)
  })

  it.each([
    ['sin la 052', () => m.con052.mockResolvedValue(false)],
    ['si entran todos', () => conPlan(9)],
  ])('%s: como antes, a todos y sin aviso', async (_n, preparar) => {
    preparar()
    expect(await (await aprobar()).json()).toEqual({ ok: true, resultado: 'mandada' })
    expect(m.crear.mock.calls[0][3]).toEqual([{ userId: 'vieja' }, { userId: 'nueva' }])
  })
})
