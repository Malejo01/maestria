import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS334b · /admin/docentes: solo lectura; de los alumnos salen cantidades, nunca nombres ni emails. Fija el filtro (solo docentes con
 * cuenta, no invitados), el mapeo de filas, qué pasa sin filas y que la ficha pide solo lo del docente pedido.
 */
const m = vi.hoisted(() => ({ respuestas: [] as Record<string, unknown>[][], consultas: [] as { texto: string; valores: unknown[] }[], error: null as unknown }))
vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    m.consultas.push({ texto: partes.join('?').replace(/\s+/g, ' '), valores })
    if (m.error) throw m.error
    return m.respuestas.shift() ?? []
  }),
}))

import { fichaDeDocente, listarDocentes } from './docentes-server'

const AHORA = new Date('2026-12-10T12:00:00Z')
const fila = (id: string, extra: Record<string, unknown> = {}) => ({
  id, name: `Docente ${id}`, email: `${id}@staging.invalid`, created_at: '2026-11-01T10:00:00Z', plan_nivel: null, plan_vence_el: null,
  prueba_iniciada_el: null, fundadora_desde: null, origen: null, materias: '2', grupos: 1, alumnos: '5', ultima: '2026-12-09T10:00:00Z', ...extra,
})

beforeEach(() => {
  m.respuestas = []
  m.consultas = []
  m.error = null
  vi.stubEnv('ADMIN_EMAILS', 'jefa@staging.invalid')
})
afterEach(() => vi.unstubAllEnvs())

describe('listarDocentes', () => {
  it('sin filas: lista vacía', async () => {
    expect(await listarDocentes(AHORA)).toEqual([])
  })

  it('solo pide docentes con cuenta (no invitados) y no selecciona ninguna columna de un alumno', async () => {
    await listarDocentes(AHORA)
    const t = m.consultas[0].texto
    expect(t).toMatch(/u\.role = 'DOCENTE' AND COALESCE\(u\.is_guest, false\) = false/)
    expect(t).toMatch(/m\.user_id <> u\.id/)
    expect(t).toMatch(/'ejemplo'/)
    expect(t).not.toMatch(/SELECT[^()]*\b(name|email)\b[^()]*FROM classroom_members/i)
  })

  it('arma cada docente con números convertidos, fechas en ISO y la marca de fundadora', async () => {
    m.respuestas = [[fila('d1', { fundadora_desde: '2026-11-15', origen: 'ig' }), fila('d2', { name: null, ultima: null, origen: 'canal-raro' })]]
    const r = await listarDocentes(AHORA)
    expect(r[0]).toMatchObject({ id: 'd1', nombre: 'Docente d1', email: 'd1@staging.invalid', materias: 2, grupos: 1, alumnos: 5, fundadora: true, origen: 'ig', ultimaActividad: '2026-12-09T10:00:00.000Z', altaEl: '2026-11-01T10:00:00.000Z' })
    expect(r[1]).toMatchObject({ nombre: '', ultimaActividad: null, fundadora: false, origen: null })
    expect(r[0].plan).toBeDefined()
  })

  it('un error de la base se propaga (la página decide)', async () => {
    m.error = new Error('base caída')
    await expect(listarDocentes(AHORA)).rejects.toThrow('base caída')
  })
})

describe('fichaDeDocente', () => {
  it('un id que no es de un docente: null, y no pide materias ni grupos', async () => {
    m.respuestas = [[fila('d1')]]
    expect(await fichaDeDocente('otro', AHORA)).toBeNull()
    expect(m.consultas).toHaveLength(1)
  })

  it('con el docente: materias y grupos pedidos solo por SU id, ya tipados', async () => {
    m.respuestas = [
      [fila('d1')],
      [{ id: '3', subject_name: 'Física', status: 'archived', created_at: '2026-11-02T00:00:00Z', unidades: '4' }, { id: 4, subject_name: 'Química', status: 'active', created_at: null, unidades: null }],
      [{ id: '8', name: '3.º B', status: 'closed', created_at: '2026-11-03T00:00:00Z', subject_name: 'Física', alumnos: '12', tareas: 2 }],
    ]
    const ficha = await fichaDeDocente('d1', AHORA)
    expect(ficha?.docente.id).toBe('d1')
    expect(ficha?.materias).toEqual([
      { id: 3, nombre: 'Física', archivada: true, unidades: 4, creadaEl: '2026-11-02T00:00:00.000Z' },
      { id: 4, nombre: 'Química', archivada: false, unidades: 0, creadaEl: null },
    ])
    expect(ficha?.grupos).toEqual([{ id: 8, nombre: '3.º B', materia: 'Física', cerrado: true, alumnos: 12, tareas: 2, creadoEl: '2026-11-03T00:00:00.000Z' }])
    expect(m.consultas[1].valores).toEqual(['d1'])
    expect(m.consultas[2].valores).toEqual(['d1'])
    expect(m.consultas[2].texto).toMatch(/m\.user_id <> c\.teacher_id/)
  })
})
