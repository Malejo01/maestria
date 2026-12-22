import { beforeEach, describe, expect, it, vi } from 'vitest'

/** EQB8.1 · Cada alumno de la planilla de la tarea trae sus temas flojos en ESA tarea, con una sola consulta para todos. */
const m = vi.hoisted(() => ({ dueno: true, consultas: [] as string[], intentos: [] as unknown[] | Error }))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => ({ id: 'laura', email: 'l@x' })) }))
vi.mock('@/lib/classrooms-server', () => ({
  getOwnedClassroom: vi.fn(async () => (m.dueno ? { id: 4 } : null)),
  parseOptionalDate: vi.fn(),
  parseOptionalPositiveInt: vi.fn(),
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/alumnos-docente-server', () => ({ invitadosSinEntrarDelGrupo: async () => [] }))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: async (filas: Record<string, unknown>[]) => filas }))
vi.mock('@/lib/en-vivo-server', () => ({ leerEnVivo: vi.fn(async () => null) }))
vi.mock('@/lib/db', () => ({
  sql: (strings: TemplateStringsArray) => {
    const texto = strings.join('?')
    m.consultas.push(texto)
    if (texto.includes('FROM classroom_assignments a')) return Promise.resolve([{ id: 10, title: 'Fracciones', subject_name: 'Matemática', solo_user_id: null, solo_invitacion_id: null }])
    if (texto.includes('FROM quiz_attempts att')) return m.intentos instanceof Error ? Promise.reject(m.intentos) : Promise.resolve(m.intentos)
    const base = { is_verified: true, mejor: null, promedio: null, ultimo: null }
    return Promise.resolve([
      { ...base, member_id: 1, user_id: 'ana', display_name: 'Ana', intentos: 1, mejor: 3 },
      { ...base, member_id: 2, user_id: 'beto', display_name: 'Beto', intentos: 1, mejor: 9 },
      { ...base, member_id: 3, user_id: 'cora', display_name: 'Cora', intentos: 0 },
    ])
  },
}))

import { GET } from './route'

const leer = (asignacion = '10') => GET(new Request('http://x'), { params: Promise.resolve({ id: '4', assignmentId: asignacion }) })
const intento = (userId: string, respuestas: { t: string; c: boolean; n: number }[]) => ({
  id: 1, user_id: userId, assignment_id: 10, topics: [...new Set(respuestas.map((r) => r.t))], correct_answers: 0, total_questions: respuestas.reduce((s, r) => s + r.n, 0), ungraded_answers: 0, dia: '2026-12-10', respuestas,
})

beforeEach(() => {
  m.dueno = true
  m.consultas = []
  m.intentos = [
    intento('ana', [{ t: 'Fracciones', c: false, n: 3 }, { t: 'Decimales', c: true, n: 2 }]),
    intento('beto', [{ t: 'Fracciones', c: true, n: 5 }]),
  ]
})

describe('GET assignments/[assignmentId] · temas flojos (EQB8.1)', () => {
  it('cada alumno trae sus temas flojos; quien anda bien o no entregó, una lista vacía', async () => {
    const { alumnos } = await (await leer()).json()
    const por = Object.fromEntries(alumnos.map((a: { userId: string }) => [a.userId, a]))
    expect(por.ana.temasFlojos).toEqual(['Fracciones'])
    expect(por.beto.temasFlojos).toEqual([])
    expect(por.cora.temasFlojos).toEqual([])
  })

  it('suma UNA consulta para todos los alumnos, acotada a la tarea (no una por alumno)', async () => {
    await leer()
    const deTemas = m.consultas.filter((c) => c.includes('FROM quiz_attempts att'))
    expect(deTemas).toHaveLength(1)
    expect(deTemas[0]).toContain('att.assignment_id =')
    expect(m.consultas).toHaveLength(3)
  })

  it('sin datos de tema (la lectura falla), la planilla responde igual con listas vacías', async () => {
    m.intentos = new Error('se cayó')
    const res = await leer()
    expect(res.status).toBe(200)
    const { alumnos } = await res.json()
    expect(alumnos.map((a: { temasFlojos: string[] }) => a.temasFlojos)).toEqual([[], [], []])
  })

  it('la tarea de un grupo ajeno da 404 y no lee nada', async () => {
    m.dueno = false
    const res = await leer()
    expect(res.status).toBe(404)
    expect(m.consultas).toHaveLength(0)
  })
})
