import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** COM4a · El piloto es gratis también para las cuentas (C276). Base simulada; datos ficticios. */
const m = vi.hoisted(() => ({ sql: vi.fn(), portalDeLaMateria: vi.fn(), institutoDeLaMateria: vi.fn(), usos: vi.fn(), propia: { actual: false } }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/portal-institucion-server', () => ({ portalDeLaMateria: m.portalDeLaMateria, institutoDeLaMateria: m.institutoDeLaMateria }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { accesoParaGenerar, leerMateriaPersonal } from './autodidacta-server'

const unidades = [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Tema 1' }] }]
const INSTITUTO = { id: 3, slug: 'instituto-demo', nombre: 'Instituto Demo' }
const SIN_LIMITE = { pase: null, quedan: { diagnostico: null, practica: null, simulacro: null } }
const AGOTADO = { pase: null, quedan: { diagnostico: 0, practica: 0, simulacro: 0 } }
const HOY = new Date('2026-12-22T15:00:00Z')

beforeEach(() => {
  vi.clearAllMocks()
  m.propia.actual = false
  delete process.env.MAESTRIA_PILOTO_GRATIS_HASTA
  m.institutoDeLaMateria.mockResolvedValue(INSTITUTO)
  m.portalDeLaMateria.mockResolvedValue(null)
  m.sql.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('FROM teacher_programs')) {
      return [{ id: 7, user_id: 'cuenta-1', programa_compartido_id: m.propia.actual ? null : '3', subject_name: 'Probabilidad', fecha_examen: null, units: unidades, pedagogy_profile: {}, nivel: 'Superior', pase_hasta: null, curso_id: null }]
    }
    if (q.includes('autodidacta_usos')) {
      m.usos()
      return [{ tipo: 'practica', n: 2 }, { tipo: 'diagnostico', n: 2 }]
    }
    return []
  })
})
afterEach(() => {
  delete process.env.MAESTRIA_PILOTO_GRATIS_HASTA
})

describe('COM4a · accesoParaGenerar', () => {
  it('una cuenta con una materia del instituto, con sus usos gastados, no tiene límite durante el piloto (sin la variable)', async () => {
    const r = await accesoParaGenerar('cuenta-1', 7, HOY)
    expect(r).toEqual({ personal: true, ajena: false, acceso: SIN_LIMITE })
  })
  it('con la variable en una fecha futura, igual', async () => {
    process.env.MAESTRIA_PILOTO_GRATIS_HASTA = '2027-03-12'
    const r = await accesoParaGenerar('cuenta-1', 7, HOY)
    expect(r).toMatchObject({ acceso: SIN_LIMITE })
  })
  it('con la variable en una fecha pasada vuelve el límite de hoy (402)', async () => {
    process.env.MAESTRIA_PILOTO_GRATIS_HASTA = '2026-12-01'
    const r = await accesoParaGenerar('cuenta-1', 7, HOY)
    expect(r).toMatchObject({ acceso: AGOTADO })
  })
  it('una materia que no es del instituto sigue con lo gratis, con y sin piloto', async () => {
    m.institutoDeLaMateria.mockResolvedValue(null)
    expect(await accesoParaGenerar('cuenta-1', 7, HOY)).toMatchObject({ acceso: AGOTADO })
    process.env.MAESTRIA_PILOTO_GRATIS_HASTA = '2027-03-12'
    expect(await accesoParaGenerar('cuenta-1', 7, HOY)).toMatchObject({ acceso: AGOTADO })
  })
  it('sin la 074 (el instituto no se puede leer: null) todo sigue como hoy y nada lanza', async () => {
    m.institutoDeLaMateria.mockResolvedValue(null)
    await expect(accesoParaGenerar('cuenta-1', 7, HOY)).resolves.toMatchObject({ acceso: AGOTADO })
  })
  it('la materia de otra persona sigue siendo ajena', async () => {
    expect(await accesoParaGenerar('otra', 7, HOY)).toEqual({ personal: true, ajena: true })
  })
})

describe('COM4a · leerMateriaPersonal (el TP y el simulacro leen de acá)', () => {
  it('una cuenta con la materia del instituto en piloto: sin límite, también el simulacro, y se marca como piloto gratis', async () => {
    const materia = await leerMateriaPersonal('cuenta-1', 7, HOY)
    expect(materia?.acceso).toEqual(SIN_LIMITE)
    expect(materia?.pilotoGratis).toBe(true)
    expect(materia?.portal).toBeNull()
  })
  it('piloto terminado: con sus usos, y sin la marca', async () => {
    process.env.MAESTRIA_PILOTO_GRATIS_HASTA = '2026-12-01'
    const materia = await leerMateriaPersonal('cuenta-1', 7, HOY)
    expect(materia?.acceso).toEqual(AGOTADO)
    expect(materia?.pilotoGratis).toBeFalsy()
  })
  it('una materia propia (no del instituto): con sus usos y sin la marca, con y sin piloto', async () => {
    m.institutoDeLaMateria.mockResolvedValue(null)
    const materia = await leerMateriaPersonal('cuenta-1', 7, HOY)
    expect(materia?.acceso).toEqual(AGOTADO)
    expect(materia?.pilotoGratis).toBeFalsy()
  })
  it('el invitado del portal no cambia: sin límite, sin la marca de las cuentas y sin consultar usos', async () => {
    m.portalDeLaMateria.mockResolvedValue({ slug: 'instituto-demo', nombre: 'Instituto Demo' })
    const materia = await leerMateriaPersonal('inv-1', 7, HOY, { invitado: true })
    expect(materia?.acceso).toEqual(SIN_LIMITE)
    expect(materia?.pilotoGratis).toBeFalsy()
    expect(m.usos).not.toHaveBeenCalled()
  })
})

describe('COM4a · una materia propia no consulta el instituto', () => {
  it('sin programa compartido, ni accesoParaGenerar ni leerMateriaPersonal preguntan por el instituto', async () => {
    m.propia.actual = true
    expect(await accesoParaGenerar('cuenta-1', 7, HOY)).toMatchObject({ acceso: AGOTADO })
    const materia = await leerMateriaPersonal('cuenta-1', 7, HOY)
    expect(materia?.acceso).toEqual(AGOTADO)
    expect(m.institutoDeLaMateria).not.toHaveBeenCalled()
  })
})
