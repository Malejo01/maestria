import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS334b · La portada de /admin: cada número se resuelve por su lado; si una consulta falla (una migración que no corrió) ese número
 * sale null y los demás se muestran igual. La portada nunca se cae por un dato.
 */
const m = vi.hoisted(() => ({
  consultas: [] as string[],
  falla: new Set<string>(),
  embudo: vi.fn(),
  nuevos: vi.fn(),
}))
vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (partes: TemplateStringsArray) => {
    const texto = partes.join('?').replace(/\s+/g, ' ')
    m.consultas.push(texto)
    for (const clave of m.falla) if (texto.includes(clave)) throw new Error(`falla ${clave}`)
    if (texto.includes('rastro AS')) return [{ n: 3 }]
    if (texto.includes('COUNT(DISTINCT att.user_id)')) return [{ alumnos: 7, intentos: 12 }]
    if (texto.includes('estimated_cost_usd')) return [{ mes: 4.5, hoy: 20 }]
    if (texto.includes('SELECT u.id, u.email')) return [{ id: 'd1', email: 'd1@staging.invalid', plan_nivel: null, plan_vence_el: null, prueba_iniciada_el: null, alumnos: '2' }, { id: 'd2', email: 'jefa@staging.invalid', plan_nivel: '1', plan_vence_el: null, prueba_iniciada_el: null, alumnos: 0 }]
    return []
  }),
}))
vi.mock('@/lib/embudo-server', () => ({ embudoDeDocentes: m.embudo }))
vi.mock('@/lib/reportes-server', () => ({ contarNuevos: m.nuevos }))

import { leerPortada, planesCrudos } from './portada-server'

beforeEach(() => {
  m.consultas = []
  m.falla = new Set()
  m.embudo.mockResolvedValue([{ trabado: true }, { trabado: false }, { trabado: true }])
  m.nuevos.mockResolvedValue(2)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  vi.stubEnv('ADMIN_EMAILS', 'jefa@staging.invalid')
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('leerPortada', () => {
  it('con todo andando: los números de hoy y las tarjetas', async () => {
    const r = await leerPortada(new Date('2026-12-10T12:00:00Z'))
    expect(r.hoy).toEqual({ docentesActivos: 3, alumnosQueRespondieron: 7, intentos: 12, reportesNuevos: 2 })
    expect(r.tarjetas).toMatchObject({ reportesNuevos: 2, trabados: 2, ia: { gastoDelMesUsd: 4.5, llamadasDeHoy: 20 }, docentes: 2 })
    expect(r.tarjetas.planes).not.toBeNull()
  })

  it('«hoy» es el día de Argentina, calculado por Postgres', async () => {
    await leerPortada()
    const activos = m.consultas.find((q) => q.includes('rastro AS')) ?? ''
    expect(activos).toMatch(/America\/Argentina\/Buenos_Aires/)
    expect(activos).toMatch(/u\.role = 'DOCENTE' AND COALESCE\(u\.is_guest, false\) = false/)
  })

  it('los alumnos ficticios de la materia de ejemplo no cuentan en los intentos', async () => {
    await leerPortada()
    const intentos = m.consultas.find((q) => q.includes('COUNT(DISTINCT att.user_id)')) ?? ''
    expect(intentos).toMatch(/'ejemplo'/)
    expect(intentos).toMatch(/COALESCE\(u\.role, 'ALUMNO'\) <> 'DOCENTE'/)
  })

  it('si una consulta falla, ese número queda null y los demás siguen (y se registra el error)', async () => {
    m.falla.add('estimated_cost_usd')
    const r = await leerPortada()
    expect(r.tarjetas.ia).toBeNull()
    expect(r.hoy.docentesActivos).toBe(3)
    expect(r.hoy.intentos).toBe(12)
    expect(console.error).toHaveBeenCalled()
  })

  it('si fallan el embudo y los planes: trabados, planes y docentes en null; lo de hoy sigue', async () => {
    m.embudo.mockRejectedValue(new Error('x'))
    m.falla.add('SELECT u.id, u.email')
    const r = await leerPortada()
    expect(r.tarjetas).toMatchObject({ trabados: null, planes: null, docentes: null })
    expect(r.hoy.alumnosQueRespondieron).toBe(7)
  })

  it('si fallan las consultas de hoy: null en cada uno, no se cae', async () => {
    m.falla.add('rastro AS')
    m.falla.add('COUNT(DISTINCT att.user_id)')
    m.nuevos.mockRejectedValue(new Error('y'))
    const r = await leerPortada()
    expect(r.hoy).toEqual({ docentesActivos: null, alumnosQueRespondieron: null, intentos: null, reportesNuevos: null })
  })
})

describe('planesCrudos', () => {
  it('convierte el nivel a número (null si no hay) y los alumnos a número', async () => {
    expect(await planesCrudos()).toEqual([
      { id: 'd1', email: 'd1@staging.invalid', nivel: null, venceEl: null, pruebaIniciadaEl: null, alumnos: 2 },
      { id: 'd2', email: 'jefa@staging.invalid', nivel: 1, venceEl: null, pruebaIniciadaEl: null, alumnos: 0 },
    ])
  })
})
