import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** L13.1-a · La próxima mesa del instituto para la materia sin fecha. Base simulada; datos ficticios. */
const m = vi.hoisted(() => ({ captureRouteFailure: vi.fn(), sql: vi.fn(), calendario: vi.fn(), portal: vi.fn(), instituto: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/portal-institucion-server', () => ({ portalDeLaMateria: m.portal, institutoDeLaMateria: m.instituto }))
vi.mock('@/lib/instituciones-calendario-server', () => ({ tieneLa081: vi.fn(async () => false), leerCalendarioDeLaMateria: m.calendario }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.captureRouteFailure }))
vi.mock('@/lib/como-te-fue-portal-server', () => ({ leerComoTeFuePendiente: vi.fn(async () => null) }))

import { leerMateriaPersonal } from './autodidacta-server'

const HOY = new Date('2026-12-26T15:00:00Z')
const mesa = { tipo: 'mesa', nombre: 'Mesa de febrero', desde: '2027-02-08', hasta: '2027-02-19' }
const pasada = { tipo: 'mesa', nombre: 'Mesa de diciembre', desde: '2026-12-01', hasta: '2026-12-10' }
const fila = (extra: Record<string, unknown> = {}) => ({ id: 7, subject_name: 'Probabilidad', fecha_examen: null, units: [], pedagogy_profile: {}, nivel: 'Superior', pase_hasta: null, curso_id: null, programa_compartido_id: '3', ...extra })
let materiaDe: Record<string, unknown>

beforeEach(() => {
  vi.clearAllMocks()
  // Con el piloto vigente no hay ofertas de pases: la única lectura del calendario posible es la de la pista.
  process.env.MAESTRIA_PILOTO_GRATIS_HASTA = '2027-03-31'
  materiaDe = fila()
  m.instituto.mockResolvedValue({ id: 1, slug: 'isft', nombre: 'ISFT' })
  m.portal.mockResolvedValue(null)
  m.calendario.mockResolvedValue({ institucionId: 1, conCalendario: true, calendario: [pasada, mesa] })
  m.sql.mockImplementation(async (partes: TemplateStringsArray) => (partes.join('?').includes('FROM teacher_programs') ? [materiaDe] : []))
})
afterEach(() => {
  delete process.env.MAESTRIA_PILOTO_GRATIS_HASTA
})

const leer = (opciones = {}) => leerMateriaPersonal('cuenta-1', 7, HOY, opciones)

describe('L13.1-a · proximaMesa', () => {
  it('materia del instituto sin fecha: la mesa vigente o próxima', async () => {
    expect((await leer())?.proximaMesa).toEqual(mesa)
  })

  it('sin calendario (o sin la 081, que da []), sin el campo', async () => {
    m.calendario.mockResolvedValue({ institucionId: 1, conCalendario: false, calendario: [] })
    expect((await leer()) && 'proximaMesa' in (await leer())!).toBe(false)
  })

  it('una materia propia o con fecha no consulta el calendario', async () => {
    materiaDe = fila({ programa_compartido_id: null })
    await leer()
    materiaDe = fila({ fecha_examen: '2027-02-10' })
    await leer()
    expect(m.calendario).not.toHaveBeenCalled()
  })

  it('en el portal (invitada) no consulta el calendario', async () => {
    m.portal.mockResolvedValue({ slug: 'isft', nombre: 'ISFT' })
    expect((await leer({ invitado: true }))?.proximaMesa).toBeUndefined()
    expect(m.calendario).not.toHaveBeenCalled()
  })

  it('si la lectura falla, la materia sale igual sin pista y se avisa', async () => {
    m.calendario.mockRejectedValue(new Error('se cayó'))
    const materia = await leer()
    expect(materia?.id).toBe(7)
    expect(materia?.proximaMesa).toBeUndefined()
    expect(m.captureRouteFailure).toHaveBeenCalledTimes(1)
  })

  it('si falta la migración, sin pista y sin aviso', async () => {
    m.calendario.mockRejectedValue(Object.assign(new Error('column does not exist'), { code: '42703' }))
    expect((await leer())?.proximaMesa).toBeUndefined()
    expect(m.captureRouteFailure).not.toHaveBeenCalled()
  })
})
