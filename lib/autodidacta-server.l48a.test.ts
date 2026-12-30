import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** L48-1 (I1) · `leerMateriaPersonal` (la pantalla y la API de la materia) no ofrece pases del instituto con el examen pasado. */
const m = vi.hoisted(() => ({ sql: vi.fn(), examen: { actual: null as string | null } }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/portal-institucion-server', () => ({ portalDeLaMateria: vi.fn(async () => null), institutoDeLaMateria: vi.fn(async () => null) }))
vi.mock('@/lib/instituciones-calendario-server', () => ({
  tieneLa081: vi.fn(async () => true),
  leerCalendarioDeLaMateria: vi.fn(async () => ({ institucionId: 3, conCalendario: true, calendario: [{ tipo: 'mesa', nombre: 'Mesa ficticia', desde: '2027-02-08', hasta: '2027-03-12' }] })),
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { leerMateriaPersonal } from './autodidacta-server'

const HOY = new Date('2027-02-20T15:00:00Z')

beforeEach(() => {
  process.env.MAESTRIA_PILOTO_GRATIS_HASTA = '2027-01-01'
  process.env.MAESTRIA_PRECIO_PASE_MESA_TODAS = '2222'
  process.env.MERCADOPAGO_ACCESS_TOKEN = 'token-de-prueba' // ux77: sin forma de pagar no hay ofertas
  m.sql.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('pases_del_instituto')) return []
    if (q.includes('FROM teacher_programs'))
      return [{ id: 7, programa_compartido_id: '3', subject_name: 'Materia Ficticia', fecha_examen: m.examen.actual, units: [], pedagogy_profile: {}, nivel: 'Superior', pase_hasta: null, curso_id: null }]
    return []
  })
})
afterEach(() => {
  delete process.env.MAESTRIA_PILOTO_GRATIS_HASTA
  delete process.env.MAESTRIA_PRECIO_PASE_MESA_TODAS
  delete process.env.MERCADOPAGO_ACCESS_TOKEN
})

describe('L48-1 · las ofertas de la materia según su fecha de examen', () => {
  it.each([
    ['2027-02-19', undefined],
    ['2027-02-20', 1],
    ['2027-02-21', 1],
    [null, 1],
  ])('examen %s', async (examen, cuantas) => {
    m.examen.actual = examen
    expect((await leerMateriaPersonal('cuenta-1', 7, HOY))?.ofertas?.length).toBe(cuantas)
  })
})
