import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L51 (C616): en la materia del curso del instituto no se cambia el área ni el carácter de las unidades. */
const { sqlMock, cursosSinPlan } = vi.hoisted(() => ({ sqlMock: vi.fn(), cursosSinPlan: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'doc' }) }))
vi.mock('@/lib/plan-del-curso-server', () => ({ cursosSinPlan }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { MATERIA_DEL_INSTITUTO as T } from '@/lib/textos'
import { PATCH } from './route'

const materia = { subject_name: 'Didáctica', pedagogy_profile: {}, units: [{ id: 'u1', name: 'Números', topics: [] }] }
let existe: boolean
const pedir = (cuerpo: unknown) =>
  PATCH(new Request('http://x', { method: 'PATCH', body: JSON.stringify(cuerpo) }), { params: Promise.resolve({ id: '12' }) })
const escrituras = () => sqlMock.mock.calls.filter(([p]) => (p as TemplateStringsArray).join('?').includes('UPDATE'))

beforeEach(() => {
  vi.clearAllMocks()
  existe = true
  cursosSinPlan.mockResolvedValue({ materias: [12], grupos: [] })
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => (existe && partes.join('?').includes('SELECT') ? [structuredClone(materia)] : []))
})

describe('PATCH area · materia del curso del instituto', () => {
  it.each([
    ['el área', { area: 'matematica' }],
    ['el carácter de una unidad', { unidadId: 'u1', caracter: 'conceptual' }],
  ])('%s: 403 con su texto y sin escribir', async (_caso, cuerpo) => {
    const res = await pedir(cuerpo)
    expect(res.status).toBe(403)
    expect((await res.json()).error).toBe(T.noSeEdita)
    expect(escrituras()).toEqual([])
  })

  it('una que no es suya sigue siendo 404', async () => {
    existe = false
    expect((await pedir({ area: 'matematica' })).status).toBe(404)
    expect(cursosSinPlan).not.toHaveBeenCalled()
  })

  it('una personal (o pasado el piloto) se cambia como siempre', async () => {
    cursosSinPlan.mockResolvedValue({ materias: [], grupos: [] })
    expect((await pedir({ area: 'matematica' })).status).toBe(200)
    expect(escrituras()).toHaveLength(1)
  })
})
