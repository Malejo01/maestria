import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** LS334b · El embudo de docentes: fechas de cada paso por docente; los admins (ADMIN_EMAILS) y los de ejemplo no cuentan. */
const m = vi.hoisted(() => ({ filas: [] as Record<string, unknown>[], textos: [] as string[], error: null as unknown }))
vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (partes: TemplateStringsArray) => {
    m.textos.push(partes.join('?').replace(/\s+/g, ' '))
    if (m.error) throw m.error
    return m.filas
  }),
}))

import { embudoDeDocentes } from './embudo-server'

const AHORA = new Date('2026-12-10T12:00:00Z')
const fila = (id: string, extra: Record<string, unknown> = {}) => ({
  id, name: `Docente ${id}`, email: `${id}@staging.invalid`, registro: '2026-11-01T10:00:00Z', materia: null, grupo: null, tarea: null, primer_alumno: null, cinco_alumnos: null, ...extra,
})

beforeEach(() => {
  m.filas = []
  m.textos = []
  m.error = null
  vi.stubEnv('ADMIN_EMAILS', 'jefa@staging.invalid')
})
afterEach(() => vi.unstubAllEnvs())

describe('embudoDeDocentes', () => {
  it('sin docentes: lista vacía', async () => {
    expect(await embudoDeDocentes(AHORA)).toEqual([])
  })

  it('la consulta excluye invitados y usuarios de ejemplo, y no cuenta al propio docente como alumno', async () => {
    await embudoDeDocentes(AHORA)
    const t = m.textos[0]
    expect(t).toMatch(/role = 'DOCENTE' AND COALESCE\(is_guest, false\) = false/)
    expect(t).toMatch(/to_jsonb\(users\) ->> 'ejemplo'/)
    expect(t).toMatch(/att\.user_id <> c\.teacher_id/)
  })

  it('los admins no cuentan en el embudo', async () => {
    m.filas = [fila('d1'), fila('d2', { email: 'jefa@staging.invalid' }), fila('d3', { email: 'JEFA@staging.invalid' })]
    const r = await embudoDeDocentes(AHORA)
    expect(r.map((d) => d.id)).toEqual(['d1'])
  })

  it('cada docente queda en el último paso que alcanzó (con las fechas pasadas en ISO)', async () => {
    m.filas = [
      fila('d1', { materia: '2026-11-02T00:00:00Z', grupo: new Date('2026-11-03T00:00:00Z') }),
      fila('d2'),
    ]
    const r = await embudoDeDocentes(AHORA)
    const d1 = r.find((d) => d.id === 'd1')
    const d2 = r.find((d) => d.id === 'd2')
    expect(d1).toMatchObject({ nombre: 'Docente d1', email: 'd1@staging.invalid', paso: 'grupo', indice: 2, terminado: false })
    expect(d1?.desde).toBe('2026-11-03T00:00:00.000Z')
    expect(d2).toMatchObject({ paso: 'registro', indice: 0, desde: '2026-11-01T10:00:00.000Z' })
  })

  it('un paso del medio que falta no se saltea: se queda en el anterior', async () => {
    m.filas = [fila('d1', { materia: '2026-11-02T00:00:00Z', tarea: '2026-11-05T00:00:00Z' })]
    expect((await embudoDeDocentes(AHORA))[0]).toMatchObject({ paso: 'materia', indice: 1 })
  })

  it('un error de la base se propaga', async () => {
    m.error = new Error('base caída')
    await expect(embudoDeDocentes(AHORA)).rejects.toThrow('base caída')
  })
})
