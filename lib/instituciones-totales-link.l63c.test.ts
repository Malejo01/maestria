/** L63 (K6, I3) · Los totales de los cursos con link son solo agregados: nada dice qué docente tiene un curso que suma. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const sqlMock = vi.hoisted(() => vi.fn())
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: async () => true }))
vi.mock('@/lib/instituciones-server', () => ({ miInstitucion: async () => ({ id: 7, nombre: 'X', rol: 'coordinacion' }) }))

import { totalesDeLink } from './instituciones-totales-link-server'

beforeEach(() => {
  sqlMock.mockReset()
  vi.stubEnv('MAESTRIA_COORDINACION_TOTALES_LINK', '1')
})
afterEach(() => vi.unstubAllEnvs())

describe('totalesDeLink no lleva docentes', () => {
  it('aunque la fila los trajera, el resultado son solo números', async () => {
    sqlMock.mockResolvedValueOnce([{ abiertos: 3, cursos: 3, cerrados: 1, cursos_con_practica: 3, cursos_con_nota: 3, alumnos: 15, practicas: 20, promedio: '7', docente_id: 'docente-ana', docentes: ['docente-ana', 'docente-beto'] }])
    const r = (await totalesDeLink('coord'))!
    for (const valor of Object.values(r)) expect(typeof valor).toBe('number')
    expect(JSON.stringify(r)).not.toMatch(/docente/)
  })

  it('la consulta no saca docente_id hacia afuera: ni lo selecciona, ni lo junta, ni agrupa por él', async () => {
    sqlMock.mockResolvedValueOnce([{}])
    await totalesDeLink('coord')
    const consulta = (sqlMock.mock.calls[0][0] as string[]).join('?')
    // Solo para unir: el dueño del curso es docente del instituto, y no cuenta como alumno.
    expect(consulta.match(/\S*\s*\S*\s*c\.docente_id/g)?.map((m) => m.trim())).toEqual(['m.user_id = c.docente_id', 't.user_id <> c.docente_id'])
    expect(consulta).not.toMatch(/ARRAY_AGG|JSON_AGG|STRING_AGG|x\.docente|GROUP BY[^\n]*docente/i)
  })
})
