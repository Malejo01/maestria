import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** LS334b · Los datos del criterio de verificación: los de ejemplo y los admins no cuentan; con `docenteId`, solo ese docente; «pagando» pide plan activo y vigente. */
const m = vi.hoisted(() => ({ filas: [] as Record<string, unknown>[], consultas: [] as { texto: string; valores: unknown[] }[], error: null as unknown }))
vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    m.consultas.push({ texto: partes.join('?').replace(/\s+/g, ' '), valores })
    if (m.error) throw m.error
    return m.filas
  }),
}))

import { docentesParaElCriterio } from './criterio-de-verificacion-server'

const fila = (extra: Record<string, unknown> = {}) => ({
  registro: '2026-11-01T10:00:00Z', email: 'd1@staging.invalid', origen: 'ig', origen_ref: null, plan_nivel: null, plan_vence_el: null,
  tiene_materia: true, primeras: ['2026-12-01T10:00:00Z'], alumnos: '3', ...extra,
})
const FUTURO = new Date(Date.now() + 10 * 86_400_000).toISOString()
const PASADO = new Date(Date.now() - 10 * 86_400_000).toISOString()

beforeEach(() => {
  m.filas = []
  m.consultas = []
  m.error = null
  vi.stubEnv('ADMIN_EMAILS', 'jefa@staging.invalid')
})
afterEach(() => vi.unstubAllEnvs())

describe('docentesParaElCriterio', () => {
  it('sin filas: lista vacía', async () => {
    expect(await docentesParaElCriterio()).toEqual([])
  })

  it('arma cada docente con los números convertidos y los campos vacíos con su valor por defecto', async () => {
    m.filas = [fila(), fila({ origen: null, tiene_materia: false, primeras: null, alumnos: null })]
    const r = await docentesParaElCriterio()
    expect(r[0]).toEqual({ origen: 'ig', origenRef: null, registro: '2026-11-01T10:00:00Z', tieneMateria: true, primerasPracticas: ['2026-12-01T10:00:00Z'], alumnos: 3, pagando: false })
    expect(r[1]).toMatchObject({ origen: null, tieneMateria: false, primerasPracticas: [], alumnos: 0 })
  })

  it('«pagando» exige nivel 1 o más Y plan vigente (no vencido)', async () => {
    m.filas = [
      fila({ plan_nivel: '1', plan_vence_el: FUTURO }),
      fila({ plan_nivel: '1', plan_vence_el: PASADO }),
      fila({ plan_nivel: '0', plan_vence_el: FUTURO }),
      fila({ plan_nivel: null, plan_vence_el: FUTURO }),
      fila({ plan_nivel: '2', plan_vence_el: null }),
    ]
    expect((await docentesParaElCriterio()).map((d) => d.pagando)).toEqual([true, false, false, false, false])
  })

  it('los admins no cuentan', async () => {
    m.filas = [fila({ email: 'jefa@staging.invalid' }), fila({ email: null })]
    expect(await docentesParaElCriterio()).toHaveLength(1)
  })

  it('sin docenteId pasa null a la consulta; con docenteId, ese id (y solo ese)', async () => {
    await docentesParaElCriterio()
    expect(m.consultas[0].valores.every((v) => v === null)).toBe(true)
    await docentesParaElCriterio('doc-7')
    expect(m.consultas[1].valores.every((v) => v === 'doc-7')).toBe(true)
    expect(m.consultas[1].valores.length).toBeGreaterThanOrEqual(3)
  })

  it('la consulta deja afuera invitados, ejemplos, grupos de ejemplo y al propio docente como alumno', async () => {
    await docentesParaElCriterio()
    const t = m.consultas[0].texto
    expect(t).toMatch(/role = 'DOCENTE' AND COALESCE\(is_guest, false\) = false/)
    expect(t).toMatch(/att\.user_id <> c\.teacher_id/)
    expect(t).toMatch(/m\.user_id <> c\.teacher_id/)
    expect(t).toMatch(/c\.status = 'open' AND m\.status = 'active'/)
  })

  it('un error de la base se propaga', async () => {
    m.error = new Error('base caída')
    await expect(docentesParaElCriterio()).rejects.toThrow('base caída')
  })
})
