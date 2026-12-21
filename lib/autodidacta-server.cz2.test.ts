import { beforeEach, describe, expect, it, vi } from 'vitest'

/** CZ2 · «Archivadas» no lista la materia que quedó vacía porque sus resultados se juntaron (079). Base simulada. */
const m = vi.hoisted(() => ({ sql: vi.fn(), consultas: [] as string[], sin079: false }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/valvulas-institucion', async (original) => ({ ...(await original<typeof import('@/lib/valvulas-institucion')>()), tieneLa079: vi.fn(async () => !m.sin079) }))
vi.mock('@/lib/portal-institucion-server', () => ({ portalDeLaMateria: vi.fn() }))

import { leerAutodidacta } from './autodidacta-server'

beforeEach(() => {
  vi.clearAllMocks()
  m.consultas = []
  m.sin079 = false
  m.sql.mockImplementation(async (partes: TemplateStringsArray) => {
    const t = partes.join('?').replace(/\s+/g, ' ').trim()
    m.consultas.push(t)
    if (t.includes("status = 'active'")) return []
    if (t.includes('movido_de')) {
      if (m.sin079) throw Object.assign(new Error('no existe la columna'), { code: '42703' })
      return [{ id: 7, subject_name: 'Álgebra' }]
    }
    return [{ id: 8, subject_name: 'Álgebra' }, { id: 9, subject_name: 'Física' }]
  })
})

describe('CZ2 · leerAutodidacta, «Archivadas»', () => {
  it('la consulta excluye la archivada sin resultados propios y con filas movidas desde ella', async () => {
    const estado = await leerAutodidacta('u')
    const q = m.consultas.find((t) => t.includes('movido_de'))!
    expect(q).toContain("t.status = 'archived'")
    expect(q).toMatch(/NOT \( NOT EXISTS \(SELECT 1 FROM autodidacta_resultados p WHERE p\.program_id = t\.id\) AND EXISTS \(SELECT 1 FROM autodidacta_resultados j WHERE j\.movido_de = t\.id\) \)/)
    expect(q).not.toMatch(/DELETE/)
    expect(estado.archivadas).toEqual([{ id: 7, nombre: 'Álgebra' }])
  })
  it('una archivada con resultados propios, o archivada por «Aprobé» (sin filas movidas desde ella), sigue saliendo', async () => {
    const q = (await leerAutodidacta('u'), m.consultas.find((t) => t.includes('movido_de'))!)
    // Solo se oculta con las DOS condiciones juntas: sin resultados propios Y con filas que vienen de ella.
    expect(q.match(/NOT EXISTS/g)).toHaveLength(1)
    expect(q.match(/EXISTS \(SELECT 1 FROM autodidacta_resultados/g)).toHaveLength(2)
  })
  it('sin la 079 (la válvula en no), la consulta de hoy, exacta, y nunca nombra movido_de', async () => {
    m.sin079 = true
    const estado = await leerAutodidacta('u')
    expect(estado.archivadas).toEqual([{ id: 8, nombre: 'Álgebra' }, { id: 9, nombre: 'Física' }])
    expect(m.consultas.some((t) => t.includes('movido_de'))).toBe(false)
    expect(m.consultas[m.consultas.length - 1]).toBe("SELECT id, subject_name FROM teacher_programs WHERE user_id = ? AND personal = TRUE AND status = 'archived' ORDER BY updated_at DESC, id DESC LIMIT 50")
    expect(m.consultas).toHaveLength(2)
  })
})
