import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L48-5 (J2): qué materia queda anotada al generar. */
const { cursosSinPlan, pedidoDelCursoSinPlan } = vi.hoisted(() => ({ cursosSinPlan: vi.fn(), pedidoDelCursoSinPlan: vi.fn() }))
vi.mock('@/lib/plan-del-curso-server', () => ({ cursosSinPlan, pedidoDelCursoSinPlan }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { acotarAlProgramaDelCurso, type PedidoAcotable } from './plan-del-curso'
import { materiaDelPedidoParaElRegistro } from './materia-del-registro-server'

const programa = { subject_name: 'Física', units: [{ topics: [{ id: 't1', name: 'Cinemática' }] }], nivel: null, grado: null, pedagogy_profile: null }
const pedido = (extra: Record<string, unknown> = {}) =>
  ({ teacherProgramId: 12, subject: 'Física', subjectUnits: [], topics: [{ id: 't1', name: 'Cinemática' }], mode: 'practico', difficulty: 'intermedio', previousQuestions: [], carrera: '', ...extra }) as PedidoAcotable & { teacherProgramId: number }

beforeEach(() => {
  cursosSinPlan.mockResolvedValue({ materias: [12], grupos: [] })
  pedidoDelCursoSinPlan.mockImplementation(async (_d: string, _m: number, p: PedidoAcotable) => acotarAlProgramaDelCurso(p, programa))
})

describe('la materia del registro', () => {
  it('una personal se anota tal cual', async () => {
    expect(await materiaDelPedidoParaElRegistro('doc', pedido({ teacherProgramId: 30, subject: 'Otra' }))).toBe(30)
  })
  it('la del instituto, si el pedido es de su programa', async () => {
    expect(await materiaDelPedidoParaElRegistro('doc', pedido())).toBe(12)
  })
  it.each([
    ['otra materia escrita a mano', { subject: 'Historia' }],
    ['un tema que no está', { topics: [{ id: 'x', name: 'Roma' }] }],
    ['el id de un tema con otro nombre', { topics: [{ id: 't1', name: 'Roma' }] }],
  ])('la del instituto con %s: no se anota, y cuenta', async (_caso, extra) => {
    expect(await materiaDelPedidoParaElRegistro('doc', pedido(extra))).toBeNull()
  })
  it('sin materia, nada', async () => {
    expect(await materiaDelPedidoParaElRegistro('doc', pedido({ teacherProgramId: undefined }))).toBeNull()
  })
})
