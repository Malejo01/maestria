import { beforeEach, describe, expect, it, vi } from 'vitest'

const sql = vi.fn()
const crear = vi.fn()
const fuera = vi.fn()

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
vi.mock('@/lib/planes-server', () => ({ bloqueoParaMandar: async () => null, bloqueoIndividual: async () => null }))
vi.mock('@/lib/destinatarios-server', () => ({ crearTareaParaAlumnos: (...args: unknown[]) => crear(...args) }))
vi.mock('@/lib/fuera-del-cupo-server', () => ({ fueraDelCupoDelGrupo: (...args: unknown[]) => fuera(...args) }))

import { POST } from './route'
import { FUERA_DEL_CUPO } from '@/lib/textos'

const consulta = () => sql.mock.calls.map((c) => (c[0] as string[]).join('?'))
let previa: Record<string, unknown>[] = []

const mandar = async (cuerpo: Record<string, unknown> = {}) => {
  const res = await POST(
    new Request('http://x', { method: 'POST', body: JSON.stringify({ teacherQuizId: 5, ...cuerpo }) }),
    { params: Promise.resolve({ id: '1' }) },
  )
  return { status: res.status, body: await res.json() }
}

beforeEach(() => {
  previa = []
  sql.mockReset().mockImplementation(async (partes: string[]) => {
    const texto = partes.join('?')
    if (texto.includes('FROM teacher_quizzes')) return [{ id: 5, teacher_program_id: 3, status: 'saved', tipo: null }]
    if (texto.includes('SELECT a.id')) return previa
    if (texto.includes('INSERT INTO classroom_assignments')) return [{ id: 9 }]
    return []
  })
  crear.mockReset().mockResolvedValue({ ok: true, assignmentId: 9 })
  fuera.mockReset().mockResolvedValue(null)
})

const conAfuera = { userIds: ['c'], invitacionIds: [8], adentro: [{ userId: 'a' }] }

describe('L59 (O3): mandar una tarea con el cupo pasado', () => {
  it('nadie afuera: al grupo, como hoy', async () => {
    const r = await mandar()
    expect(r.status).toBe(200)
    expect(r.body.fueraDelCupo).toBeUndefined()
    expect(crear).not.toHaveBeenCalled()
    expect(consulta().some((q) => q.includes('INSERT INTO classroom_assignments'))).toBe(true)
  })

  it('con gente afuera: queda para la lista y se cuenta', async () => {
    fuera.mockResolvedValue(conAfuera)
    const r = await mandar()
    expect(r.body.fueraDelCupo).toBe(2)
    expect(crear.mock.calls[0][3]).toEqual([{ userId: 'a' }])
    expect(consulta().some((q) => q.includes('INSERT INTO classroom_assignments'))).toBe(false)
  })

  it('una tarea que el grupo ya tenía no se toca', async () => {
    previa = [{ id: 9, para_varios: 'false', solo_user_id: null, solo_invitacion_id: null }]
    fuera.mockResolvedValue(conAfuera)
    const r = await mandar()
    expect(r.body.fueraDelCupo).toBeUndefined()
    expect(fuera).not.toHaveBeenCalled()
    expect(crear).not.toHaveBeenCalled()
  })

  it('una individual que se abre: las fechas se cambian solo si la creación salió bien', async () => {
    previa = [{ id: 9, para_varios: 'false', solo_user_id: 'a', solo_invitacion_id: null }]
    fuera.mockResolvedValue(conAfuera)
    const actualizo = () => consulta().some((q) => q.includes('SET opens_at'))
    crear.mockResolvedValue({ ok: false, motivo: 'alumnoAjeno' })
    await mandar({ dueAt: '2099-01-01T00:00:00Z' })
    expect(actualizo()).toBe(false)
    crear.mockImplementation(async () => {
      expect(actualizo()).toBe(false)
      return { ok: true, assignmentId: 9 }
    })
    await mandar({ dueAt: '2099-01-01T00:00:00Z' })
    expect(actualizo()).toBe(true)
    // Con la fecha nueva, una que ya había cerrado se vuelve a abrir.
    expect(crear.mock.calls[1][2]).toMatchObject({ sumarSiYaEsta: true, cierreNuevo: null })
  })

  it('a algunos alumnos: a los de afuera no les llega', async () => {
    fuera.mockResolvedValue(conAfuera)
    const r = await mandar({ destinatarios: [{ userId: 'a' }, { userId: 'c' }] })
    expect(crear.mock.calls[0][3]).toEqual([{ userId: 'a' }])
    expect(r.body).toMatchObject({ destinatarios: 1, fueraDelCupo: 1 })
  })

  it('si todos los elegidos están afuera, no se crea y se dice', async () => {
    fuera.mockResolvedValue(conAfuera)
    const r = await mandar({ destinatarios: [{ invitacionId: 8 }] })
    expect(r.status).toBe(409)
    expect(r.body.error).toBe(FUERA_DEL_CUPO.nadie)
    expect(crear).not.toHaveBeenCalled()
  })
})
