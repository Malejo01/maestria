import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** COM4c · La acreditación de los pases del instituto y el acceso que dan. Base simulada; datos ficticios. */
const m = vi.hoisted(() => ({ captureRouteFailure: vi.fn(), sql: vi.fn(), tieneLa081: vi.fn(), consultas: [] as { q: string; v: unknown[] }[], pasesDelInstituto: { actual: null as string | null | 'falla' | 'cae' } }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/portal-institucion-server', () => ({ portalDeLaMateria: vi.fn(async () => null), institutoDeLaMateria: vi.fn(async () => null) }))
vi.mock('@/lib/instituciones-calendario-server', () => ({ tieneLa081: m.tieneLa081 }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.captureRouteFailure }))

import { accesoParaGenerar, acreditarPaseDelInstituto, acreditarPaseHasta, leerMateriaPersonal, pasesVigentes } from './autodidacta-server'

const unidades = [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Tema 1' }] }]
const AGOTADO = { pase: null, quedan: { diagnostico: 0, practica: 0, simulacro: 0 } }
const HOY = new Date('2027-03-20T15:00:00Z')
const faltaTabla = Object.assign(new Error('no existe'), { code: '42P01' })
const materia = (extra: Record<string, unknown> = {}) => ({ id: 7, user_id: 'cuenta-1', programa_compartido_id: '3', subject_name: 'Probabilidad', fecha_examen: null, units: unidades, pedagogy_profile: {}, nivel: 'Superior', pase_hasta: null, curso_id: null, ...extra })
let materiaDe: Record<string, unknown>

beforeEach(() => {
  vi.clearAllMocks()
  m.consultas = []
  m.pasesDelInstituto.actual = null
  m.tieneLa081.mockResolvedValue(true)
  materiaDe = materia()
  delete process.env.MAESTRIA_PILOTO_GRATIS_HASTA
  process.env.MAESTRIA_PILOTO_GRATIS_HASTA = '2027-01-01'
  m.sql.mockImplementation(async (partes: TemplateStringsArray, ...v: unknown[]) => {
    const q = partes.join('?')
    m.consultas.push({ q, v })
    if (q.includes('pases_del_instituto') && q.includes('SELECT')) {
      if (m.pasesDelInstituto.actual === 'falla') throw faltaTabla
      if (m.pasesDelInstituto.actual === 'cae') throw new Error('red caída')
      return [{ hasta: m.pasesDelInstituto.actual }]
    }
    if (q.includes('INSERT INTO pases_del_instituto')) return []
    if (q.includes('UPDATE teacher_programs SET pase_hasta')) return [{ id: 7 }]
    if (q.includes('UPDATE teacher_programs SET pase_corrido_el')) return []
    if (q.includes('FROM teacher_programs')) return [materiaDe]
    if (q.includes('autodidacta_usos')) return [{ tipo: 'practica', n: 2 }, { tipo: 'diagnostico', n: 2 }]
    return []
  })
})
afterEach(() => {
  delete process.env.MAESTRIA_PILOTO_GRATIS_HASTA
})

describe('COM4c · el acceso con un pase del instituto', () => {
  it('con una fila vigente del instituto de la materia, el acceso es el del pase (ilimitado, hasta esa fecha)', async () => {
    m.pasesDelInstituto.actual = '2027-07-30'
    const r = await accesoParaGenerar('cuenta-1', 7, HOY)
    expect(r).toEqual({ personal: true, ajena: false, acceso: { pase: '2027-07-30', quedan: { diagnostico: null, practica: null, simulacro: null } } })
  })

  it('pregunta por el día argentino de hoy: un pase vencido no cuenta', async () => {
    await accesoParaGenerar('cuenta-1', 7, HOY)
    const consulta = m.consultas.find((c) => c.q.includes('pases_del_instituto'))
    expect(consulta?.v).toContain('2027-03-20')
    expect(consulta?.v).toContain('cuenta-1')
  })

  it('una materia de otro instituto (la consulta no encuentra pase) sigue con lo gratis', async () => {
    m.pasesDelInstituto.actual = null
    expect(await accesoParaGenerar('cuenta-1', 7, HOY)).toMatchObject({ acceso: AGOTADO })
  })

  it('el pase de la materia, si es más largo, gana', async () => {
    m.pasesDelInstituto.actual = '2027-03-25'
    materiaDe = materia({ pase_hasta: '2027-04-10' })
    expect(await accesoParaGenerar('cuenta-1', 7, HOY)).toMatchObject({ acceso: { pase: '2027-04-10' } })
  })

  it('sin la 081 no consulta nada de pases y todo sigue como hoy', async () => {
    m.tieneLa081.mockResolvedValue(false)
    m.pasesDelInstituto.actual = '2027-07-30'
    expect(await accesoParaGenerar('cuenta-1', 7, HOY)).toMatchObject({ acceso: AGOTADO })
    expect(m.consultas.some((c) => c.q.includes('pases_del_instituto'))).toBe(false)
  })

  it('si la tabla desapareció en el medio (42P01), como sin la 081 y sin lanzar', async () => {
    m.pasesDelInstituto.actual = 'falla'
    await expect(accesoParaGenerar('cuenta-1', 7, HOY)).resolves.toMatchObject({ acceso: AGOTADO })
  })

  it('una materia propia (sin programa compartido) no consulta pases del instituto', async () => {
    materiaDe = materia({ programa_compartido_id: null })
    m.pasesDelInstituto.actual = '2027-07-30'
    expect(await accesoParaGenerar('cuenta-1', 7, HOY)).toMatchObject({ acceso: AGOTADO })
    expect(m.consultas.some((c) => c.q.includes('pases_del_instituto'))).toBe(false)
  })

  it('leerMateriaPersonal (la pantalla, el TP y el simulacro) ve el mismo pase', async () => {
    m.pasesDelInstituto.actual = '2027-07-30'
    const r = await leerMateriaPersonal('cuenta-1', 7, HOY)
    expect(r?.acceso.pase).toBe('2027-07-30')
  })
})

describe('COM4c · acreditarPaseHasta (una materia por mesa)', () => {
  it('pone la fecha del turno con el GREATEST de siempre (no acorta un pase más largo) y libera el corrimiento', async () => {
    expect(await acreditarPaseHasta('cuenta-1', 7, '2027-03-12')).toBe(true)
    const update = m.consultas.find((c) => c.q.includes('UPDATE teacher_programs SET pase_hasta'))
    expect(update?.q).toContain('GREATEST')
    expect(update?.v).toContain('2027-03-12')
    expect(m.consultas.some((c) => c.q.includes('pase_corrido_el = NULL'))).toBe(true)
  })
  it('una materia que no es de esa persona, o una fecha que no existe: false y no escribe', async () => {
    m.sql.mockImplementationOnce(async () => [])
    expect(await acreditarPaseHasta('otra', 7, '2027-03-12')).toBe(false)
    m.consultas = []
    expect(await acreditarPaseHasta('cuenta-1', 7, '2027-02-30')).toBe(false)
    expect(m.consultas).toEqual([])
  })
})

describe('COM4c · acreditarPaseDelInstituto (todas las materias)', () => {
  const pase = { userId: 'cuenta-1', institucionId: 3, alcance: 'mesa_todas' as const, turno: 'Mesa de marzo', hasta: '2027-03-12', pagoId: 41 }
  it('una fila por pago, idempotente por pago_id', async () => {
    expect(await acreditarPaseDelInstituto(pase)).toBe(true)
    const insert = m.consultas.find((c) => c.q.includes('INSERT INTO pases_del_instituto'))
    expect(insert?.q).toContain('ON CONFLICT (pago_id) DO NOTHING')
    expect(insert?.v).toEqual(['cuenta-1', 3, 'mesa_todas', 'Mesa de marzo', '2027-03-12', 41])
  })
  it('sin la 081, o con un alcance que no es de todas, o una fecha imposible: false y no escribe', async () => {
    m.tieneLa081.mockResolvedValue(false)
    expect(await acreditarPaseDelInstituto(pase)).toBe(false)
    m.tieneLa081.mockResolvedValue(true)
    expect(await acreditarPaseDelInstituto({ ...pase, alcance: 'mesa_materia' as never })).toBe(false)
    expect(await acreditarPaseDelInstituto({ ...pase, hasta: '2027-02-30' })).toBe(false)
    expect(m.consultas.some((c) => c.q.includes('INSERT'))).toBe(false)
  })
})

describe('COM4c (revisión) · las lecturas no se caen por el pase del instituto', () => {
  it('un error que no es de migración se degrada a sin pase y se avisa; la lectura no lanza', async () => {
    m.pasesDelInstituto.actual = 'cae'
    await expect(accesoParaGenerar('cuenta-1', 7, HOY)).resolves.toMatchObject({ acceso: AGOTADO })
    await expect(leerMateriaPersonal('cuenta-1', 7, HOY)).resolves.toMatchObject({ acceso: AGOTADO })
    expect(m.captureRouteFailure).toHaveBeenCalled()
  })
  it('la consulta pide el instituto con el portal activo y la materia personal', async () => {
    await accesoParaGenerar('cuenta-1', 7, HOY)
    const q = m.consultas.find((c) => c.q.includes('pases_del_instituto'))?.q ?? ''
    expect(q).toContain('portal_activo = TRUE')
    expect(q).toContain('t.personal = TRUE')
  })
})

describe('COM4c (revisión) · pasesVigentes', () => {
  it('separa el pase de la materia del pase del instituto', async () => {
    m.pasesDelInstituto.actual = '2027-07-30'
    materiaDe = materia({ pase_hasta: '2027-04-10' })
    expect(await pasesVigentes('cuenta-1', 7, HOY)).toEqual({ deLaMateria: '2027-04-10', delInstituto: '2027-07-30' })
  })
  it('un pase de la materia vencido no cuenta', async () => {
    materiaDe = materia({ pase_hasta: '2027-03-01' })
    expect(await pasesVigentes('cuenta-1', 7, HOY)).toEqual({ deLaMateria: null, delInstituto: null })
  })
})
