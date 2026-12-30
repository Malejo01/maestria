import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L62-3 · «Mandala a los que faltan»: suma a la lista de la tarea a los del grupo que no la tienen. */
const sql = vi.fn()
const crear = vi.fn()
const fuera = vi.fn()
const individual = vi.fn()

vi.mock('@/lib/db', () => ({ sql: (...args: unknown[]) => sql(...args) }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'doc', email: 'doc@ejemplo.test' }) }))
vi.mock('@/lib/classrooms-server', () => ({
  getOwnedClassroom: async () => ({ id: 1, teacher_program_id: 3, units: [{ id: 'u' }] }),
  getClassroomAssignments: async () => [],
  parseOptionalDate: () => null,
  parseOptionalPositiveInt: () => null,
}))
vi.mock('@/lib/aula-pendiente', () => ({ aulaSinPrograma: () => false }))
vi.mock('@/lib/borrador-docente-server', () => ({ frenoPorBorrador: async () => null }))
vi.mock('@/lib/hitos-server', () => ({ marcarHitoDespues: () => {} }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaMandar: async () => null, bloqueoIndividual: (...a: unknown[]) => individual(...a) }))
vi.mock('@/lib/destinatarios-server', () => ({ crearTareaParaAlumnos: (...args: unknown[]) => crear(...args) }))
vi.mock('@/lib/fuera-del-cupo-server', () => ({ fueraDelCupoDelGrupo: (...args: unknown[]) => fuera(...args) }))
vi.mock('@/lib/invitaciones-pendientes-server', () => ({ pendientesDelGrupo: async () => [{ id: 8 }] }))

import { POST } from './route'

let previa: Record<string, unknown>[] = []
let miembros: Record<string, unknown>[] = []
const mandar = async (cuerpo: Record<string, unknown> = {}) => {
  const res = await POST(
    new Request('http://x', { method: 'POST', body: JSON.stringify({ teacherQuizId: 5, ...cuerpo }) }),
    { params: Promise.resolve({ id: '1' }) },
  )
  return { status: res.status, body: await res.json() }
}

beforeEach(() => {
  previa = [{ id: 9, para_varios: 'true' }]
  miembros = [{ user_id: 'a' }, { user_id: 'b' }]
  sql.mockReset().mockImplementation(async (partes: string[]) => {
    const texto = partes.join('?')
    if (texto.includes('FROM teacher_quizzes')) return [{ id: 5, teacher_program_id: 3, status: 'saved', tipo: null }]
    if (texto.includes('SELECT a.id')) return previa
    if (texto.includes('FROM classroom_members')) return miembros
    return []
  })
  crear.mockReset().mockResolvedValue({ ok: true, assignmentId: 9 })
  fuera.mockReset().mockResolvedValue(null)
  individual.mockReset().mockResolvedValue(null)
})

describe('L62-3 · mandar al grupo una tarea que ya va a algunos', () => {
  it('sin pedirlo: 409 como antes', async () => {
    const r = await mandar()
    expect(r.status).toBe(409)
    expect(r.body.codigo).toBe('yaMandada')
    expect(crear).not.toHaveBeenCalled()
  })

  it('pidiéndolo: suma a miembros e invitaciones, sin fechas y sin pasar por el freno de alumnos sueltos', async () => {
    const r = await mandar({ sumarALosQueFaltan: true })
    expect(r.status).toBe(200)
    expect(r.body.destinatarios).toBe(3)
    expect(crear.mock.calls[0][2]).toEqual({ teacherQuizId: 5, sumarSiYaEsta: true })
    expect(crear.mock.calls[0][3]).toEqual([{ userId: 'a' }, { userId: 'b' }, { invitacionId: 8 }])
    expect(individual).not.toHaveBeenCalled()
  })

  it('con gente todavía fuera del cupo: solo a los de adentro, y lo dice', async () => {
    fuera.mockResolvedValue({ userIds: ['b'], invitacionIds: [], adentro: [{ userId: 'a' }] })
    const r = await mandar({ sumarALosQueFaltan: true })
    expect(crear.mock.calls[0][3]).toEqual([{ userId: 'a' }])
    expect(r.body.fueraDelCupo).toBe(1)
  })

  it('grupo vacío o nadie con cupo: no crea nada', async () => {
    fuera.mockResolvedValue({ userIds: ['a'], invitacionIds: [], adentro: [] })
    expect((await mandar({ sumarALosQueFaltan: true })).status).toBeGreaterThanOrEqual(400)
    expect(crear).not.toHaveBeenCalled()
  })

  it('si la tarea ya cerró, se informa', async () => {
    crear.mockResolvedValue({ ok: false, motivo: 'yaCerro' })
    expect((await mandar({ sumarALosQueFaltan: true })).body.codigo).toBe('yaCerro')
  })
})
