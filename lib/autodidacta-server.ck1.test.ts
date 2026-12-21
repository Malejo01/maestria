import { beforeEach, describe, expect, it, vi } from 'vitest'

/** CK1 · leerAutodidacta ordena por el examen que viene, con el día de Argentina y sin consultas nuevas. Base simulada. */
const m = vi.hoisted(() => ({ sql: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
// CZ2: la válvula de la 079 se mockea (en «no») para que el conteo siga siendo el de las dos consultas de siempre.
vi.mock('@/lib/valvulas-institucion', async (original) => ({ ...(await original<typeof import('@/lib/valvulas-institucion')>()), tieneLa079: vi.fn(async () => false) }))
vi.mock('@/lib/portal-institucion-server', () => ({ portalDeLaMateria: vi.fn() }))

import { leerAutodidacta } from './autodidacta-server'

const fila = (id: number, fecha: string | null) => ({ id, subject_name: `M${id}`, fecha_examen: fecha, units: [], pedagogy_profile: {} })
// Lo que devuelve el SQL de antes: fecha ASC, sin fecha al final.
const FILAS = [fila(1, '2026-12-19'), fila(2, '2026-12-23'), fila(3, '2027-01-09'), fila(4, null)]

beforeEach(() => {
  vi.clearAllMocks()
  m.sql.mockImplementation(async (partes: TemplateStringsArray) => (partes.join('?').includes("status = 'active'") ? FILAS : []))
})

describe('CK1 · leerAutodidacta', () => {
  it('el examen pasado va al final y las dos consultas de siempre', async () => {
    const estado = await leerAutodidacta('u', new Date('2026-12-20T15:00:00Z'))
    expect(estado.materias.map((x) => x.id)).toEqual([2, 3, 4, 1])
    expect(m.sql).toHaveBeenCalledTimes(2)
  })
  it('a las 23:30 de Argentina, el examen de hoy sigue primero', async () => {
    m.sql.mockImplementation(async (partes: TemplateStringsArray) => (partes.join('?').includes("status = 'active'") ? [fila(1, '2026-12-20'), fila(2, '2026-12-22')] : []))
    const estado = await leerAutodidacta('u', new Date('2026-12-21T02:30:00Z'))
    expect(estado.materias.map((x) => x.id)).toEqual([1, 2])
  })
})
