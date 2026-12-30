import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** EQB14.3 (decisión 17): mandar desde la ficha una tarea que ya va a algunos alumnos. La ruta con `crearTareaParaAlumnos` de verdad. */
const { sqlMock, getTeacherViewer } = vi.hoisted(() => ({ sqlMock: vi.fn(), getTeacherViewer: vi.fn() }))

vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaMandar: vi.fn(async () => null), bloqueoIndividual: vi.fn(async () => null) }))
vi.mock('@/lib/hitos-server', () => ({ marcarHitoDespues: vi.fn() }))
vi.mock('@/lib/borrador-docente-server', () => ({ frenoPorBorrador: vi.fn(async () => null), cuestionarioEsBorrador: vi.fn(async () => false) }))
vi.mock('@/lib/invitaciones-pendientes-server', () => ({ pendientesDelGrupo: vi.fn(async () => []) }))
vi.mock('@/lib/classrooms-server', () => ({
  getOwnedClassroom: vi.fn(async () => ({ id: 9, teacher_program_id: 31, status: 'open' })),
  getClassroomAssignments: vi.fn(async () => []),
  parseOptionalDate: vi.fn((v: unknown) => (v ? new Date(v as string) : undefined)),
  parseOptionalPositiveInt: vi.fn((v: unknown) => (v ? Number(v) : undefined)),
}))

import { POST } from './route'
import { olvidarLa052 } from '@/lib/destinatarios-server'
import { MANDAR_A_ALUMNOS, TAREA_PARA_VARIOS } from '@/lib/textos'

// EQD4.2 · Reloj fijo: la fecha pedida (5/1/2027) pasaba a ser pasada y el 409 se volvía 400.
beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-27T12:00:00Z') }))
afterEach(() => void vi.useRealTimers())

/** La asignación que ya existe, y su lista (un Set: como el índice único de la 052). */
let paraVarios: boolean
let lista: Set<string>
let vence: Date | null
/** EQB17.4: la individual de antes (028): a quién va solo, y qué tipo de tarea es. */
let soloUsuario: string | null
let soloInvitacion: string | null
/** EQB18.2b: qué le pasa a la individual justo antes del UPDATE. */
let entreMedio: 'lista' | 'retirada' | null
let retirada: boolean
let tipo: string | null
let consultas: string[]

beforeEach(() => {
  vi.clearAllMocks()
  olvidarLa052()
  paraVarios = true
  lista = new Set(['julieta'])
  vence = null
  soloUsuario = null
  soloInvitacion = null
  entreMedio = null
  retirada = false
  tipo = null
  consultas = []
  getTeacherViewer.mockResolvedValue({ id: 'docente', email: 'd@example.com' })
  sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const q = partes.join('?').replace(/\s+/g, ' ')
    consultas.push(q)
    if (q.includes('to_regclass')) return [{ tabla: 'classroom_assignment_alumnos', marca: true }]
    if (q.includes('FROM classrooms c JOIN')) return [{ teacher_program_id: 31, units: [{ id: 'u1' }] }]
    if (q.includes('FROM teacher_programs')) return [{ subject_name: 'Lengua', units: [{ id: 'u1' }] }]
    if (q.includes('FROM teacher_quizzes')) return [{ id: 4, teacher_program_id: 31, status: 'saved', tipo }]
    if (q.includes('FROM classroom_members')) return (valores[1] as string[]).filter((id) => id !== 'ajeno').map((user_id) => ({ user_id }))
    if (q.includes('SELECT a.id, a.para_varios')) return [{ id: 50, para_varios: paraVarios, due_at: vence, solo_user_id: soloUsuario, solo_invitacion_id: soloInvitacion }]
    // EQB18.2: el camino «a todo el grupo».
    if (q.includes("to_jsonb(a) ->> 'para_varios'")) return retirada ? [] : [{ id: 50, para_varios: String(paraVarios), solo_user_id: soloUsuario, solo_invitacion_id: soloInvitacion }]
    if (q.startsWith(' UPDATE classroom_assignments') && q.includes('solo_user_id = NULL')) {
      // La misma fila (sus intentos cuelgan de ella): una sola sentencia con las condiciones nuevas y sin destinatario.
      expect(q).toContain('solo_invitacion_id = NULL')
      expect(q).toContain('max_attempts = ')
      expect(valores.at(-1)).toBe(50)
      expect(q).toContain("(to_jsonb(classroom_assignments) ->> 'para_varios') IS DISTINCT FROM 'true'")
      // Otro pedido se metió entre la lectura y el UPDATE.
      if (entreMedio === 'lista') { paraVarios = true; soloUsuario = null; soloInvitacion = null; return [] }
      if (entreMedio === 'retirada') { retirada = true; return [] }
      soloUsuario = null
      soloInvitacion = null
      return [{ id: 50 }]
    }
    if (q.includes('INSERT INTO classroom_assignments ') && q.includes('ON CONFLICT')) return [{ id: 50 }]
    if (q.includes('WITH previa')) {
      // Una sola sentencia: la marca, solo_* en NULL y las filas van juntas.
      for (const parte of ['FOR UPDATE', 'UPDATE classroom_assignments', 'para_varios = TRUE', 'solo_user_id = NULL', 'INSERT INTO classroom_assignment_alumnos', 'ON CONFLICT DO NOTHING'])
        expect(q).toContain(parte)
      expect(valores[0]).toBe(50)
      // Como Postgres: quien la tenía sale de la fila, no del pedido.
      if (soloUsuario) lista.add(soloUsuario)
      for (const id of valores[1] as string[]) lista.add(id)
      soloUsuario = null
      paraVarios = true
      return []
    }
    if (q.includes('INSERT INTO classroom_assignment_alumnos') && !q.includes('WITH nueva')) {
      expect(q).toContain('ON CONFLICT DO NOTHING')
      // Dentro de un UNION, Postgres tipa como text un parámetro sin cast: «column assignment_id is of type integer».
      expect(q.match(/SELECT \?::int,/g)).toHaveLength(2)
      expect(q).toContain('unnest(?::text[])')
      expect(q).toContain('unnest(?::int[])')
      expect(valores[0]).toBe(50)
      for (const id of valores[1] as string[]) lista.add(id)
    }
    return []
  })
})

const mandar = (userId: string, extra: Record<string, unknown> = {}) =>
  POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ teacherQuizId: 4, destinatarios: [{ userId }], sumar: true, ...extra }) }), {
    params: Promise.resolve({ id: '9' }),
  })
const creoAsignacion = () => consultas.some((q) => q.includes('INSERT INTO classroom_assignments ') || q.includes('DELETE'))

describe('POST assignments · la tarea ya está asignada', () => {
  it('a algunos alumnos: suma a este, sin crear ni retirar nada, y el otro la conserva', async () => {
    const res = await mandar('clara')
    expect(res.status).toBe(200)
    expect((await res.json()).assignment.id).toBe(50)
    expect([...lista].sort()).toEqual(['clara', 'julieta'])
    expect(creoAsignacion()).toBe(false)
  })

  it('mandarla dos veces no duplica el destinatario', async () => {
    await mandar('clara')
    expect((await mandar('clara')).status).toBe(200)
    expect([...lista].sort()).toEqual(['clara', 'julieta'])
  })

  it('un alumno que no es del grupo: 400 y la lista no cambia', async () => {
    expect((await mandar('ajeno')).status).toBe(400)
    expect([...lista]).toEqual(['julieta'])
  })

  it('a todo el grupo: 409 y no toca nada', async () => {
    paraVarios = false
    expect((await mandar('clara')).status).toBe(409)
    expect([...lista]).toEqual(['julieta'])
    expect(creoAsignacion()).toBe(false)
  })

  it('sin `sumar` (o con algo que no es true): 409, como «Mandar la tarea» → «Elegir alumnos»', async () => {
    expect((await mandar('clara', { sumar: undefined })).status).toBe(409)
    expect((await mandar('clara', { sumar: 'true' })).status).toBe(409)
    expect([...lista]).toEqual(['julieta'])
  })

  it('si la que está ya venció: 409 con su propio texto y no suma', async () => {
    vence = new Date(Date.now() - 60_000)
    const res = await mandar('clara')
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: MANDAR_A_ALUMNOS.errores.yaCerro, codigo: 'yaCerro' })
    expect([...lista]).toEqual(['julieta'])
  })

  it('EQB18.1: el rechazo lleva su código, además del texto', async () => {
    expect(await (await mandar('ajeno')).json()).toEqual({ error: MANDAR_A_ALUMNOS.errores.alumnoAjeno, codigo: 'alumnoAjeno' })
    expect(await (await mandar('clara', { sumar: undefined })).json()).toEqual({ error: MANDAR_A_ALUMNOS.errores.yaAsignada, codigo: 'yaAsignada' })
  })

  it('si todavía no venció, suma', async () => {
    vence = new Date(Date.now() + 86_400_000)
    expect((await mandar('clara')).status).toBe(200)
    expect(lista.has('clara')).toBe(true)
  })

  it('con fechas o intentos propios no se suma en silencio: 409', async () => {
    expect((await mandar('clara', { dueAt: '2027-01-05T00:00:00Z' })).status).toBe(409)
    expect((await mandar('clara', { maxAttempts: 2 })).status).toBe(409)
    expect([...lista]).toEqual(['julieta'])
  })
})

describe('EQB17.4 · la tarea ya está mandada a uno solo', () => {
  beforeEach(() => {
    paraVarios = false
    soloUsuario = 'julieta'
    lista = new Set()
  })

  it('pasa a lista con los dos, sin crear ni retirar, y mandarla otra vez no duplica', async () => {
    const res = await mandar('clara')
    expect(res.status).toBe(200)
    expect((await res.json()).assignment.id).toBe(50)
    expect([...lista].sort()).toEqual(['clara', 'julieta'])
    expect(creoAsignacion()).toBe(false)
    expect((await mandar('clara')).status).toBe(200)
    expect([...lista].sort()).toEqual(['clara', 'julieta'])
  })

  it('a quien ya la tiene: 200 y la asignación queda como estaba', async () => {
    expect((await mandar('julieta')).status).toBe(200)
    expect([soloUsuario, paraVarios, lista.size]).toEqual(['julieta', false, 0])
  })

  it('cerrada, con fechas propias, sin `sumar`, alumno ajeno o diagnóstico: no se convierte', async () => {
    vence = new Date(Date.now() - 60_000)
    expect((await mandar('clara')).status).toBe(409)
    vence = null
    expect((await mandar('clara', { maxAttempts: 2 })).status).toBe(409)
    expect((await mandar('clara', { sumar: undefined })).status).toBe(409)
    expect((await mandar('ajeno')).status).toBe(400)
    tipo = 'diagnostico'
    expect((await mandar('clara')).status).toBe(409)
    expect([soloUsuario, paraVarios, lista.size]).toEqual(['julieta', false, 0])
  })
})

describe('EQB18.2 · mandar a todo el grupo una tarea individual', () => {
  const aTodos = (extra: Record<string, unknown> = {}) =>
    POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ teacherQuizId: 4, ...extra }) }), { params: Promise.resolve({ id: '9' }) })
  const borroOInserto = () => consultas.some((q) => q.includes('INSERT INTO classroom_assignments') || q.includes('DELETE'))

  beforeEach(() => {
    paraVarios = false
    lista = new Set()
  })

  it.each([
    ['de un alumno con cuenta', 'julieta', null],
    ['de una invitación', null, '12'],
  ])('%s: la abre a todos en la misma asignación', async (_caso, usuario, invitacion) => {
    soloUsuario = usuario
    soloInvitacion = invitacion
    const res = await aTodos()
    expect(res.status).toBe(200)
    expect((await res.json()).assignment.id).toBe(50)
    expect([soloUsuario, soloInvitacion, paraVarios, lista.size]).toEqual([null, null, false, 0])
    expect(borroOInserto()).toBe(false)
  })

  it('un diagnóstico de un solo alumno no se abre: 409 con su código y sin tocar nada', async () => {
    soloUsuario = 'julieta'
    tipo = 'diagnostico'
    const res = await aTodos()
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: TAREA_PARA_VARIOS.diagnosticoIndividual, codigo: 'yaIndividual' })
    expect(soloUsuario).toBe('julieta')
    expect(borroOInserto()).toBe(false)
    expect(consultas.some((q) => q.startsWith(' UPDATE'))).toBe(false)
  })

  it('si entre la lectura y el UPDATE pasó a ser una lista: 409 yaMandada, sin upsert', async () => {
    soloUsuario = 'julieta'
    entreMedio = 'lista'
    const res = await aTodos()
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: TAREA_PARA_VARIOS.yaMandada, codigo: 'yaMandada' })
    expect(borroOInserto()).toBe(false)
  })

  it('si entre la lectura y el UPDATE se retiró: se manda de nuevo', async () => {
    soloUsuario = 'julieta'
    entreMedio = 'retirada'
    expect((await aTodos()).status).toBe(200)
    expect(borroOInserto()).toBe(true)
  })

  it('una del grupo se vuelve a mandar como siempre', async () => {
    expect((await aTodos()).status).toBe(200)
    expect(borroOInserto()).toBe(true)
  })
})
