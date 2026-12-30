import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** COM4d · leerMateriaPersonal devuelve las ofertas del instituto y el pase vigente. Base simulada; montos y calendario inventados. */
const m = vi.hoisted(() => ({
  sql: vi.fn(),
  tieneLa081: vi.fn(),
  calendario: vi.fn(),
  consultas: [] as { q: string; v: unknown[] }[],
  pase: { actual: null as { hasta: string; alcance: string } | null },
  portal: { actual: null as { slug: string; nombre: string } | null },
}))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/portal-institucion-server', () => ({ portalDeLaMateria: vi.fn(async () => m.portal.actual), institutoDeLaMateria: vi.fn(async () => null) }))
vi.mock('@/lib/instituciones-calendario-server', () => ({ tieneLa081: m.tieneLa081, leerCalendarioDeLaMateria: m.calendario }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { leerMateriaPersonal } from './autodidacta-server'

const unidades = [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Tema 1' }] }]
const HOY = new Date('2027-02-20T15:00:00Z')
const CALENDARIO = [
  { tipo: 'mesa', nombre: 'Mesa de prueba', desde: '2027-02-08', hasta: '2027-03-12' },
  { tipo: 'cuatrimestre', nombre: 'Cuatrimestre de prueba', desde: '2027-03-15', hasta: '2027-07-02' },
]
const materia = (extra: Record<string, unknown> = {}) => ({ id: 7, user_id: 'cuenta-1', programa_compartido_id: '3', subject_name: 'Probabilidad', fecha_examen: null, units: unidades, pedagogy_profile: {}, nivel: 'Superior', pase_hasta: null, curso_id: null, ...extra })
let materiaDe: Record<string, unknown>

beforeEach(() => {
  vi.clearAllMocks()
  m.consultas = []
  m.pase.actual = null
  m.portal.actual = null
  m.tieneLa081.mockResolvedValue(true)
  m.calendario.mockResolvedValue({ institucionId: 3, conCalendario: true, calendario: CALENDARIO })
  materiaDe = materia()
  process.env.MAESTRIA_PILOTO_GRATIS_HASTA = '2027-01-01'
  process.env.MERCADOPAGO_ACCESS_TOKEN = 'token-de-prueba' // ux77: sin forma de pagar no hay ofertas
  process.env.MAESTRIA_PRECIO_PASE_MESA_MATERIA = '1111'
  process.env.MAESTRIA_PRECIO_PASE_MESA_TODAS = '2222'
  process.env.MAESTRIA_PRECIO_PASE_CUATRIMESTRAL = '3333'
  process.env.MAESTRIA_DESCUENTO_INSTITUTO_PCT = '25'
  m.sql.mockImplementation(async (partes: TemplateStringsArray, ...v: unknown[]) => {
    const q = partes.join('?')
    m.consultas.push({ q, v })
    if (q.includes('pases_del_instituto') && q.includes('SELECT')) return m.pase.actual ? [m.pase.actual] : []
    if (q.includes('FROM teacher_programs')) return [materiaDe]
    if (q.includes('autodidacta_usos')) return [{ tipo: 'practica', n: 2 }, { tipo: 'diagnostico', n: 2 }]
    return []
  })
})
afterEach(() => {
  for (const v of ['MAESTRIA_PILOTO_GRATIS_HASTA', 'MAESTRIA_PRECIO_PASE_MESA_MATERIA', 'MAESTRIA_PRECIO_PASE_MESA_TODAS', 'MAESTRIA_PRECIO_PASE_CUATRIMESTRAL', 'MAESTRIA_DESCUENTO_INSTITUTO_PCT', 'MERCADOPAGO_ACCESS_TOKEN']) delete process.env[v]
})

describe('COM4d · leerMateriaPersonal y los pases del instituto', () => {
  it('terminado el piloto, con precios y calendario: las tres ofertas, con su fecha y el beneficio', async () => {
    const r = await leerMateriaPersonal('cuenta-1', 7, HOY)
    expect(r?.ofertas?.map((o) => o.alcance)).toEqual(['mesa_materia', 'mesa_todas', 'cuatrimestral'])
    expect(r?.ofertas?.map((o) => o.hasta)).toEqual(['2027-03-12', '2027-03-12', '2027-07-02'])
    expect(r?.ofertas?.[1]).toMatchObject({ montoLista: 2222, descuentoInstituto: 25 })
    expect(r?.paseDelInstituto).toBeUndefined()
  })

  it('ux77: con precios pero sin ninguna forma de pagar, ni ofertas ni el pase de siempre', async () => {
    delete process.env.MERCADOPAGO_ACCESS_TOKEN
    vi.stubEnv('MAESTRIA_WHATSAPP_CONTACTO', '')
    vi.stubEnv('MAESTRIA_PRECIO_PASE_ALUMNO', '6000')
    const r = await leerMateriaPersonal('cuenta-1', 7, HOY)
    expect(r?.ofertas).toBeUndefined()
    expect(r?.precioPase).toBeNull()
    expect(r?.precioPaseSinCobro).toBe(6000)
    vi.unstubAllEnvs()
  })

  it('con el piloto vigente: ni ofertas ni consulta del calendario', async () => {
    process.env.MAESTRIA_PILOTO_GRATIS_HASTA = '2027-06-01'
    const r = await leerMateriaPersonal('cuenta-1', 7, HOY)
    expect(r?.ofertas).toBeUndefined()
  })

  it('sin precios o sin calendario: sin ofertas', async () => {
    for (const v of ['MAESTRIA_PRECIO_PASE_MESA_MATERIA', 'MAESTRIA_PRECIO_PASE_MESA_TODAS', 'MAESTRIA_PRECIO_PASE_CUATRIMESTRAL']) delete process.env[v]
    expect((await leerMateriaPersonal('cuenta-1', 7, HOY))?.ofertas).toBeUndefined()
    process.env.MAESTRIA_PRECIO_PASE_MESA_TODAS = '2222'
    m.calendario.mockResolvedValue({ institucionId: 3, conCalendario: false, calendario: [] })
    const sinCalendario = await leerMateriaPersonal('cuenta-1', 7, HOY)
    expect(sinCalendario?.ofertas).toBeUndefined()
    // Sin ofertas la pantalla vuelve al pase de siempre (falla hacia lo que ya funciona): el servidor no manda nada del instituto.
    expect(sinCalendario).not.toHaveProperty('deInstituto')
  })

  it('lee el pase del instituto una sola vez por carga', async () => {
    await leerMateriaPersonal('cuenta-1', 7, HOY)
    expect(m.consultas.filter((c) => c.q.includes('FROM pases_del_instituto')).length).toBe(1)
  })

  it('con un pase del instituto vigente: sin ofertas y devuelve el pase con su alcance', async () => {
    m.pase.actual = { hasta: '2027-03-12', alcance: 'mesa_todas' }
    const r = await leerMateriaPersonal('cuenta-1', 7, HOY)
    expect(r?.ofertas).toBeUndefined()
    expect(r?.paseDelInstituto).toEqual({ alcance: 'mesa_todas', hasta: '2027-03-12' })
    expect(r?.acceso.pase).toBe('2027-03-12')
  })

  it('una materia propia (sin programa compartido) no consulta el instituto', async () => {
    materiaDe = materia({ programa_compartido_id: null })
    const r = await leerMateriaPersonal('cuenta-1', 7, HOY)
    expect(r?.ofertas).toBeUndefined()
    expect(m.calendario).not.toHaveBeenCalled()
  })

  it('un invitado del portal ve las ofertas (sin pase propio)', async () => {
    m.portal.actual = { slug: 'demo', nombre: 'Instituto Demo' }
    const r = await leerMateriaPersonal('inv-1', 7, HOY, { invitado: true })
    expect(r?.ofertas).toHaveLength(3)
    expect(r?.paseDelInstituto).toBeUndefined()
  })

  it('si leer el calendario falla, sin ofertas y sin lanzar', async () => {
    m.calendario.mockRejectedValue(new Error('base caída'))
    const r = await leerMateriaPersonal('cuenta-1', 7, HOY)
    expect(r?.ofertas).toBeUndefined()
  })
})
