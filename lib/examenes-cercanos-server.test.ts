import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  miembros: [] as Record<string, unknown>[],
  invitaciones: [] as Record<string, unknown>[],
  fichas: [] as Record<string, unknown>[],
  sinUsar: [] as Record<string, unknown>[],
  consultas: [] as string[],
  sinFichas: false,
}))

vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (partes: TemplateStringsArray) => {
    const t = partes.join('?').replace(/\s+/g, ' ')
    m.consultas.push(t)
    if (t.includes('FROM fichas_alumno f')) {
      if (m.sinFichas) throw Object.assign(new Error('no existe'), { code: '42P01' })
      return m.fichas
    }
    if (t.includes('m.display_name, m.fecha_examen')) return m.miembros
    if (t.includes('i.nombre, i.fecha_examen')) return m.invitaciones
    if (t.includes('FROM classroom_invitations i') && t.includes('i.created_at')) return m.sinUsar
    if (t.includes('quiz_attempts')) return []
    return []
  }),
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { leerExamenesCercanos } from './alumnos-docente-server'

const ahora = new Date('2026-12-09T13:00:00Z')

beforeEach(() => {
  m.miembros = []
  m.invitaciones = []
  m.fichas = []
  m.sinUsar = []
  m.consultas = []
  m.sinFichas = false
})

describe('leerExamenesCercanos (AY3)', () => {
  it('sin nadie con fecha, no lee intentos ni invitaciones', async () => {
    expect(await leerExamenesCercanos('doc', ahora)).toEqual([])
    expect(m.consultas.some((c) => c.includes('quiz_attempts'))).toBe(false)
    expect(m.consultas).toHaveLength(3) // sólo las tres fuentes de fecha
  })
  it('junta la fecha de la preparación (051) y la de la ficha (027) del mismo alumno', async () => {
    m.miembros = [{ user_id: 'u1', display_name: 'Juan Gómez', fecha: '2026-12-11' }]
    m.fichas = [{ user_id: 'u1', invitation_id: null, fecha: '2026-12-15', nombre: 'Juan Gómez' }]
    const [a] = await leerExamenesCercanos('doc', ahora)
    expect(a.clave).toBe('alumno-u1')
    expect([...a.fechas].sort()).toEqual(['2026-12-11', '2026-12-15'])
    expect(a.href).toBe('/teacher/alumnos/u1')
    expect(a.pendiente).toBe(false)
  })
  it('un alumno que sólo tiene la fecha en la ficha también aparece', async () => {
    m.fichas = [{ user_id: 'u2', invitation_id: null, fecha: '2026-12-12', nombre: 'Ana' }]
    expect((await leerExamenesCercanos('doc', ahora)).map((a) => a.clave)).toEqual(['alumno-u2'])
  })
  it('las invitaciones: sólo las que siguen sin usarse', async () => {
    m.invitaciones = [
      { id: 5, nombre: 'Lucía', fecha: '2026-12-12' },
      { id: 6, nombre: 'Beto', fecha: '2026-12-12' },
    ]
    m.sinUsar = [{ id: 5, nombre: 'Lucía', contexto: null, created_at: '2026-12-01T00:00:00Z', grupo_id: 1, grupo_nombre: 'G', join_code: 'ABC123', materia_id: 1, subject_name: 'M' }]
    const lista = await leerExamenesCercanos('doc', ahora)
    expect(lista.map((a) => a.clave)).toEqual(['invitacion-5'])
    expect(lista[0].pendiente).toBe(true)
    expect(lista[0].href).toBe('/teacher/alumnos/invitacion/5')
  })
  it('sin la tabla de fichas (027) o sin la columna, esa fuente queda vacía y no rompe', async () => {
    m.sinFichas = true
    m.miembros = [{ user_id: 'u1', display_name: 'Juan', fecha: '2026-12-11' }]
    expect(await leerExamenesCercanos('doc', ahora)).toHaveLength(1)
  })
})
