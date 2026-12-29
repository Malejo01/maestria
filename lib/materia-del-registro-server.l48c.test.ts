import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L48-5 (J2): qué materia queda anotada al generar. */
const { cursosSinPlan, pedidoDelCursoSinPlan } = vi.hoisted(() => ({ cursosSinPlan: vi.fn(), pedidoDelCursoSinPlan: vi.fn() }))
vi.mock('@/lib/plan-del-curso-server', () => ({ cursosSinPlan, pedidoDelCursoSinPlan }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: async () => [{ subject_name: 'Física', units: [{ topics: [{ id: 't1', name: 'Cinemática' }] }], pedagogy_profile: null }] }))

import { acotarAlProgramaDelCurso, type PedidoAcotable } from './plan-del-curso'
import { coincidenConLasGuardadas, pedidoParaElRegistro } from './materia-del-registro-server'

const programa = { subject_name: 'Física', units: [{ topics: [{ id: 't1', name: 'Cinemática' }] }], nivel: null, grado: null, pedagogy_profile: null }
const pedido = (extra: Record<string, unknown> = {}) =>
  ({ teacherProgramId: 12, subject: 'Física', subjectUnits: [], topics: [{ id: 't1', name: 'Cinemática' }], mode: 'practico', difficulty: 'intermedio', previousQuestions: [], carrera: '', ...extra }) as PedidoAcotable & { teacherProgramId: number }

beforeEach(() => {
  cursosSinPlan.mockResolvedValue({ materias: [12], grupos: [] })
  pedidoDelCursoSinPlan.mockImplementation(async (_d: string, _m: number, p: PedidoAcotable) => acotarAlProgramaDelCurso(p, programa))
})

const registro = (extra: Record<string, unknown> = {}, opciones?: { conTextoLibre?: boolean; conservarTextoPropio?: boolean }) => pedidoParaElRegistro('doc', pedido(extra), opciones)

describe('la materia del registro', () => {
  it('una personal se anota tal cual, sin tocar el pedido', async () => {
    const r = await registro({ teacherProgramId: 30, subject: 'Otra' }, { conTextoLibre: true })
    expect(r).toMatchObject({ materiaId: 30, params: { subject: 'Otra' } })
  })
  it('la del instituto se anota con el pedido del programa, no con el que llegó', async () => {
    const r = await registro({ subject: 'Historia', pedagogyContext: 'otra cosa', topics: [{ id: 't1', name: 'Roma' }] })
    expect(r).toMatchObject({ materiaId: 12, params: { subject: 'Física', topics: [{ id: 't1', name: 'Cinemática' }] } })
    expect(r.params.pedagogyContext).toBeUndefined()
  })
  it.each([
    ['un tema que no está', { topics: [{ id: 'x', name: 'Roma' }] }, undefined],
    ['texto libre que hay que conservar', {}, { conTextoLibre: true }],
  ])('la del instituto con %s: no se anota, y cuenta', async (_caso, extra, opciones) => {
    expect((await registro(extra, opciones)).materiaId).toBeNull()
  })
  it('conservando el texto propio: con un contexto escrito no se anota ni se toca', async () => {
    const r = await registro({ pedagogyContext: 'mi enfoque' }, { conservarTextoPropio: true })
    expect(r).toMatchObject({ materiaId: null, params: { pedagogyContext: 'mi enfoque' } })
    expect((await registro({}, { conservarTextoPropio: true })).materiaId).toBe(12)
  })
  it('sin materia, nada', async () => {
    expect((await registro({ teacherProgramId: undefined })).materiaId).toBeNull()
  })
})

describe('las preguntas que se mandan a corregir', () => {
  const guardada = { id: 'a', question: '¿Uno?', options: ['x'] }
  it('coinciden con las guardadas aunque cambie el orden de las claves', () => {
    expect(coincidenConLasGuardadas([{ options: ['x'], question: '¿Uno?', id: 'a' }], [guardada])).toBe(true)
  })
  it('no coinciden si cambió el texto, o si la misma va dos veces', () => {
    expect(coincidenConLasGuardadas([{ ...guardada, question: 'otra' }], [guardada])).toBe(false)
    expect(coincidenConLasGuardadas([guardada, guardada], [guardada])).toBe(false)
  })
  it('los ids repetidos que la pantalla renombra siguen coincidiendo', () => {
    expect(coincidenConLasGuardadas([guardada, { ...guardada, id: 'a-2' }], [guardada, guardada])).toBe(true)
  })
})
