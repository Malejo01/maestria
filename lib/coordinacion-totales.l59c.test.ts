/** L59 · K6 y K8: los totales aparecen desde 3 cursos, y los cursos cerrados se conservan. Datos ficticios. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const sqlMock = vi.hoisted(() => vi.fn())
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: async () => true }))
vi.mock('@/lib/instituciones-server', () => ({ miInstitucion: async () => ({ id: 7, nombre: 'X', rol: 'coordinacion' }) }))

import { totalesDeLink } from './instituciones-totales-link-server'

const fila = (x: Record<string, unknown>) => ({ abiertos: 3, cursos: 3, cerrados: 0, cursos_con_practica: 3, cursos_con_nota: 3, alumnos: 15, practicas: 30, promedio: '7.4', ...x })
const consulta = () => (sqlMock.mock.calls[0][0] as string[]).join('?')

beforeEach(() => {
  sqlMock.mockReset()
  vi.stubEnv('MAESTRIA_COORDINACION_TOTALES_LINK', '1')
})
afterEach(() => vi.unstubAllEnvs())

describe('K6 · desde 3 cursos', () => {
  it.each([0, 1, 2])('con %i cursos que llegan al mínimo no sale ningún número', async (cursos) => {
    sqlMock.mockResolvedValue([fila({ cursos })])
    expect(await totalesDeLink('coord')).toEqual({ abiertos: 3, alumnos: null, practicas: null, promedio: null })
  })

  it('con 3 salen', async () => {
    sqlMock.mockResolvedValue([fila({})])
    expect(await totalesDeLink('coord')).toEqual({ abiertos: 3, alumnos: 15, practicas: 30, promedio: 7.4 })
  })

  it('las prácticas y la nota piden 3 cursos cada una', async () => {
    sqlMock.mockResolvedValue([fila({ cursos_con_practica: 2, cursos_con_nota: 1 })])
    expect(await totalesDeLink('coord')).toEqual({ abiertos: 3, alumnos: 15, practicas: null, promedio: null })
  })
})

describe('K8 · los cursos cerrados', () => {
  it('cuenta cuántos de los que suman están cerrados', async () => {
    sqlMock.mockResolvedValue([fila({ cerrados: 2 })])
    expect((await totalesDeLink('coord'))!.cerrados).toBe(2)
  })

  it('entra quien compartía al cerrar, con lo que hizo hasta ese momento; la columna de la 092 se lee sin exigirla', async () => {
    sqlMock.mockResolvedValue([fila({})])
    await totalesDeLink('coord')
    const q = consulta()
    expect(q).toContain("(to_jsonb(t) ->> 'curso_cerrado_id')::int = c.id")
    expect(q).toContain('t.retirado_en = c.cerrado_el')
    expect(q).toContain('r.creado_el <= c.cerrado_el')
    expect(q).not.toMatch(/WHERE c\.institucion_id = \? AND c\.cerrado_el IS NULL\b/)
  })

  it('quien ya no es docente del instituto sigue sin contar', async () => {
    sqlMock.mockResolvedValue([fila({})])
    await totalesDeLink('coord')
    expect(consulta()).toContain("JOIN miembros_institucion m ON m.user_id = c.docente_id AND m.institucion_id = c.institucion_id AND m.rol = 'docente'")
  })
})
