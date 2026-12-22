import { beforeEach, describe, expect, it, vi } from 'vitest'

/** EQB3.2 · Cada alumno de «Quién hizo» trae su estado: hecha, empezó (respondidas de total) o sin empezar. */
const estado = vi.hoisted(() => ({ enVivo: null as unknown, falla: false, dueno: true, consultas: 0 }))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => ({ id: 'laura', email: 'l@x' })) }))
vi.mock('@/lib/classrooms-server', () => ({
  getOwnedClassroom: vi.fn(async () => (estado.dueno ? { id: 4 } : null)),
  parseOptionalDate: vi.fn(),
  parseOptionalPositiveInt: vi.fn(),
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/alumnos-docente-server', () => ({ invitadosSinEntrarDelGrupo: async () => [] }))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: async (filas: Record<string, unknown>[]) => filas }))
vi.mock('@/lib/en-vivo-server', () => ({
  leerEnVivo: vi.fn(async () => {
    estado.consultas += 1
    if (estado.falla) throw new Error('sin tabla')
    return estado.enVivo
  }),
}))
vi.mock('@/lib/db', () => ({
  sql: (strings: TemplateStringsArray) => {
    const texto = strings.join('?')
    if (texto.includes('FROM classroom_assignments a')) return Promise.resolve([{ id: 10, title: 'Fracciones', solo_user_id: null, solo_invitacion_id: null }])
    const base = { is_verified: true, mejor: null, promedio: null, ultimo: null }
    return Promise.resolve([
      { ...base, member_id: 1, user_id: 'ana', display_name: 'Ana', intentos: 1, mejor: 8 },
      { ...base, member_id: 2, user_id: 'beto', display_name: 'Beto', intentos: 0 },
      { ...base, member_id: 3, user_id: 'cora', display_name: 'Cora', intentos: 0 },
      { ...base, member_id: 4, user_id: 'dani', display_name: 'Dani', intentos: 0 },
    ])
  },
}))

import { GET } from './route'

const casillas = (respondidas: number, total: number) => Array.from({ length: total }, (_, i) => ({ numero: i + 1, estado: i < respondidas ? 'respondida' : 'sin_responder' }))
const leer = async () => (await GET(new Request('http://x'), { params: Promise.resolve({ id: '4', assignmentId: '10' }) })).json()

beforeEach(() => {
  estado.falla = false
  estado.dueno = true
  estado.consultas = 0
  estado.enVivo = {
    tipo: 'tarea',
    conProgreso: true,
    preguntas: [],
    alumnos: [
      { userId: 'ana', estado: 'termino', casillas: casillas(5, 5) },
      { userId: 'beto', estado: 'a_medias', casillas: casillas(3, 5) },
      { userId: 'cora', estado: 'sin_empezar', casillas: [] },
      { userId: 'dani', estado: 'rindiendo', casillas: casillas(0, 5) },
    ],
  }
})

describe('GET assignments/[assignmentId] · estado por alumno (EQB3.2)', () => {
  it('hecha, empezó con respondidas de total, y sin empezar', async () => {
    const { alumnos } = await leer()
    const por = Object.fromEntries(alumnos.map((a: { userId: string }) => [a.userId, a]))
    expect(por.ana).toMatchObject({ estado: 'hecha', respondidas: null, total: null })
    expect(por.beto).toMatchObject({ estado: 'empezo', respondidas: 3, total: 5 })
    expect(por.dani).toMatchObject({ estado: 'empezo', respondidas: 0, total: 5 })
    expect(por.cora).toMatchObject({ estado: 'sin_empezar', respondidas: null, total: null })
  })

  it('estadoDisponible: true con «En vivo»; false si falla, si da null o si falta la 060', async () => {
    expect((await leer()).estadoDisponible).toBe(true)
    estado.falla = true
    expect((await leer()).estadoDisponible).toBe(false)
    estado.falla = false
    estado.enVivo = null
    expect((await leer()).estadoDisponible).toBe(false)
    estado.enVivo = { tipo: 'tarea', conProgreso: false, preguntas: [], alumnos: [] }
    expect((await leer()).estadoDisponible).toBe(false)
  })

  it('0 intentos con estado `termino` en «En vivo» cae en «Empezó», no en «Sin empezar»', async () => {
    estado.enVivo = { tipo: 'tarea', conProgreso: true, preguntas: [], alumnos: [{ userId: 'cora', estado: 'termino', casillas: casillas(2, 4) }] }
    const { alumnos } = await leer()
    expect(alumnos.find((a: { userId: string }) => a.userId === 'cora')).toMatchObject({ estado: 'empezo', respondidas: 2, total: 4 })
  })

  it('una sola lectura de «En vivo» por planilla (sin N+1)', async () => {
    await leer()
    expect(estado.consultas).toBe(1)
  })

  it('si «En vivo» no se puede leer, quien no entregó queda «sin empezar» y la planilla anda igual', async () => {
    estado.falla = true
    const { alumnos } = await leer()
    expect(alumnos.map((a: { estado: string }) => a.estado)).toEqual(['hecha', 'sin_empezar', 'sin_empezar', 'sin_empezar'])
  })

  it('una docente que no es dueña del grupo no ve nada (404) y no se lee «En vivo»', async () => {
    estado.dueno = false
    const res = await GET(new Request('http://x'), { params: Promise.resolve({ id: '4', assignmentId: '10' }) })
    expect(res.status).toBe(404)
    expect(estado.consultas).toBe(0)
  })
})
