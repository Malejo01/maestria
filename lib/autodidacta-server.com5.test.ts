import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** COM5 · El tope mensual del básico: la cuenta del mes y a quién aplica. Base simulada; datos ficticios. */
const m = vi.hoisted(() => ({
  captureRouteFailure: vi.fn(),
  sql: vi.fn(),
  tieneLa081: vi.fn(),
  instituto: vi.fn(),
  portal: vi.fn(),
  consultas: [] as { q: string; v: unknown[] }[],
  usosDelMes: [] as { tipo: string; n: number }[],
  pase: null as string | null,
  usosDeSiempre: [{ tipo: 'practica', n: 2 }, { tipo: 'diagnostico', n: 1 }],
}))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/portal-institucion-server', () => ({ portalDeLaMateria: m.portal, institutoDeLaMateria: m.instituto }))
vi.mock('@/lib/instituciones-calendario-server', () => ({ tieneLa081: m.tieneLa081 }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.captureRouteFailure }))

import { accesoParaGenerar, leerMateriaPersonal } from './autodidacta-server'

const unidades = [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Tema 1' }] }]
const HOY = new Date('2027-03-20T15:00:00Z')
const materia = (extra: Record<string, unknown> = {}) => ({ id: 7, user_id: 'cuenta-1', programa_compartido_id: '3', subject_name: 'Probabilidad', fecha_examen: null, units: unidades, pedagogy_profile: {}, nivel: 'Superior', pase_hasta: null, curso_id: null, ...extra })
let materiaDe: Record<string, unknown>
const delMes = () => m.consultas.find((c) => c.q.includes('autodidacta_usos') && c.q.includes('creado_el >='))

beforeEach(() => {
  vi.clearAllMocks()
  m.consultas = []
  m.usosDelMes = []
  m.pase = null
  materiaDe = materia()
  m.tieneLa081.mockResolvedValue(true)
  m.instituto.mockResolvedValue({ id: 1, slug: 'isft', nombre: 'ISFT' })
  m.portal.mockResolvedValue(null)
  process.env.MAESTRIA_PILOTO_GRATIS_HASTA = '2027-01-01'
  process.env.MAESTRIA_BASICO_TOPE = '1'
  delete process.env.MAESTRIA_BASICO_DIAGNOSTICOS_POR_MES
  delete process.env.MAESTRIA_BASICO_PRACTICAS_POR_MES
  m.sql.mockImplementation(async (partes: TemplateStringsArray, ...v: unknown[]) => {
    const q = partes.join('?')
    m.consultas.push({ q, v })
    if (q.includes('pases_del_instituto') && q.includes('SELECT')) return [{ hasta: m.pase }]
    if (q.includes('FROM teacher_programs')) return [materiaDe]
    if (q.includes('autodidacta_usos') && q.includes('creado_el >=')) return m.usosDelMes
    if (q.includes('autodidacta_usos')) return m.usosDeSiempre
    return []
  })
})
afterEach(() => {
  delete process.env.MAESTRIA_PILOTO_GRATIS_HASTA
  delete process.env.MAESTRIA_BASICO_TOPE
  delete process.env.MAESTRIA_BASICO_DIAGNOSTICOS_POR_MES
  delete process.env.MAESTRIA_BASICO_PRACTICAS_POR_MES
})

describe('COM5 · el acceso del básico', () => {
  it('con el tope prendido, el piloto terminado y 4 prácticas este mes: no queda ninguna y se renueva el 1.º del mes siguiente', async () => {
    m.usosDelMes = [{ tipo: 'practica', n: 4 }]
    const r = await accesoParaGenerar('cuenta-1', 7, HOY)
    expect(r).toMatchObject({ acceso: { pase: null, quedan: { diagnostico: 1, practica: 0 }, basico: { renuevaEl: '2027-04-01', cupo: { diagnostico: 1, practica: 4 } } } })
  })

  it('cuenta desde el día 1.º del mes argentino y solo de esta persona y esta materia', async () => {
    await accesoParaGenerar('cuenta-1', 7, HOY)
    const c = delMes()
    expect(c?.v).toContain('2027-03-01T00:00:00-03:00')
    expect(c?.v).toContain('cuenta-1')
    expect(c?.v).toContain(7)
  })

  it('con 4 prácticas el mes pasado y ninguna en este, pasa (la consulta del mes no las ve)', async () => {
    m.usosDelMes = []
    const r = await accesoParaGenerar('cuenta-1', 7, HOY)
    expect(r).toMatchObject({ acceso: { quedan: { practica: 4, diagnostico: 1 } } })
  })

  it('el segundo diagnóstico del mes no queda; el simulacro sigue siendo del pase (lo de siempre)', async () => {
    m.usosDelMes = [{ tipo: 'diagnostico', n: 1 }]
    const r = await accesoParaGenerar('cuenta-1', 7, HOY)
    expect(r).toMatchObject({ acceso: { quedan: { diagnostico: 0, practica: 4, simulacro: 0 } } })
  })

  it('con los cupos en «2» y «6» manda la variable; con «-1» o «x», los de Mauro', async () => {
    process.env.MAESTRIA_BASICO_DIAGNOSTICOS_POR_MES = '2'
    process.env.MAESTRIA_BASICO_PRACTICAS_POR_MES = '6'
    expect(await accesoParaGenerar('cuenta-1', 7, HOY)).toMatchObject({ acceso: { quedan: { diagnostico: 2, practica: 6 } } })
    process.env.MAESTRIA_BASICO_DIAGNOSTICOS_POR_MES = '-1'
    process.env.MAESTRIA_BASICO_PRACTICAS_POR_MES = 'x'
    expect(await accesoParaGenerar('cuenta-1', 7, HOY)).toMatchObject({ acceso: { quedan: { diagnostico: 1, practica: 4 } } })
  })

  it('leerMateriaPersonal (la pantalla y el TP) ve el mismo básico', async () => {
    m.usosDelMes = [{ tipo: 'practica', n: 4 }]
    const r = await leerMateriaPersonal('cuenta-1', 7, HOY)
    expect(r?.acceso.basico).toMatchObject({ renuevaEl: '2027-04-01' })
    expect(r?.acceso.quedan.practica).toBe(0)
  })

  it('un invitado del portal también tiene el tope (por persona y por materia)', async () => {
    m.portal.mockResolvedValue({ slug: 'isft', nombre: 'ISFT' })
    m.usosDelMes = [{ tipo: 'practica', n: 4 }]
    const r = await leerMateriaPersonal('invitado-1', 7, HOY, { invitado: true })
    expect(r?.acceso.basico).toBeDefined()
    expect(r?.acceso.quedan.practica).toBe(0)
  })
})

describe('COM5 · cuándo no hay tope del básico', () => {
  const sinBasico = async () => {
    const r = await accesoParaGenerar('cuenta-1', 7, HOY)
    expect(r).toMatchObject({ personal: true, ajena: false })
    return r as { acceso: { basico?: unknown; quedan: Record<string, number | null> } }
  }

  it('sin la variable del tope: lo gratis de siempre y ni se consulta el mes', async () => {
    delete process.env.MAESTRIA_BASICO_TOPE
    const r = await sinBasico()
    expect(r.acceso.basico).toBeUndefined()
    // GRATIS (1 y 2, L59) menos los usos de siempre (1 diagnóstico y 2 prácticas).
    expect(r.acceso.quedan).toEqual({ diagnostico: 0, practica: 0, simulacro: 0 })
    expect(delMes()).toBeUndefined()
  })

  it('con la variable en otro valor («true», «0»): apagado', async () => {
    process.env.MAESTRIA_BASICO_TOPE = 'true'
    expect((await sinBasico()).acceso.basico).toBeUndefined()
    process.env.MAESTRIA_BASICO_TOPE = '0'
    expect((await sinBasico()).acceso.basico).toBeUndefined()
  })

  it('con un pase vigente (el de la materia o el del instituto): ilimitado, sin básico', async () => {
    m.pase = '2027-07-30'
    const r = await sinBasico()
    expect(r.acceso.basico).toBeUndefined()
    expect(r.acceso.quedan).toEqual({ diagnostico: null, practica: null, simulacro: null })
    m.pase = null
    materiaDe = materia({ pase_hasta: '2027-04-10' })
    expect((await sinBasico()).acceso.basico).toBeUndefined()
  })

  it('con el piloto vigente: sin límite y sin básico', async () => {
    process.env.MAESTRIA_PILOTO_GRATIS_HASTA = '2027-03-20'
    const r = await sinBasico()
    expect(r.acceso.basico).toBeUndefined()
    expect(r.acceso.quedan).toEqual({ diagnostico: null, practica: null, simulacro: null })
    expect(delMes()).toBeUndefined()
  })

  it('sin la variable del piloto, el piloto sigue: no hay tope todavía', async () => {
    delete process.env.MAESTRIA_PILOTO_GRATIS_HASTA
    expect((await sinBasico()).acceso.basico).toBeUndefined()
  })

  it('una materia que no es del instituto (propia, o el instituto no la reconoce): lo gratis de siempre', async () => {
    materiaDe = materia({ programa_compartido_id: null })
    expect((await sinBasico()).acceso.basico).toBeUndefined()
    materiaDe = materia()
    m.instituto.mockResolvedValue(null)
    expect((await sinBasico()).acceso.basico).toBeUndefined()
  })

  it('si la lectura del mes falla con un error raro, no corta a nadie: lo de siempre y a Sentry', async () => {
    m.sql.mockImplementation(async (partes: TemplateStringsArray) => {
      const q = partes.join('?')
      if (q.includes('creado_el >=')) throw new Error('red caída')
      if (q.includes('pases_del_instituto')) return [{ hasta: null }]
      if (q.includes('FROM teacher_programs')) return [materiaDe]
      return m.usosDeSiempre
    })
    expect((await sinBasico()).acceso.basico).toBeUndefined()
    expect(m.captureRouteFailure).toHaveBeenCalled()
  })
})
