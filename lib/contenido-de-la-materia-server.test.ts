import { beforeEach, describe, expect, it, vi } from 'vitest'

const sql = vi.fn()
vi.mock('@/lib/db', () => ({ sql: (...a: unknown[]) => sql(...a) }))

import { contenidoDeLaMateria } from './contenido-de-la-materia-server'

/** L43 · C553: lo que se va al borrar una materia, contado y solo si es de la docente. */
describe('contenidoDeLaMateria', () => {
  beforeEach(() => sql.mockReset())

  it('devuelve las cuentas y la modalidad', async () => {
    sql.mockResolvedValue([{ tareas: 3, grupos: 2, alumnos: 5, modalidad: 'curso' }])
    expect(await contenidoDeLaMateria(7, 'docente-1')).toEqual({ tareas: 3, grupos: 2, alumnos: 5, modalidad: 'curso' })
    const [partes, ...valores] = sql.mock.calls[0] as [TemplateStringsArray, ...unknown[]]
    const consulta = partes.join('?')
    expect(consulta).toMatch(/p\.id = \?\s+AND p\.user_id = \?/)
    expect(consulta).toMatch(/LIMIT 1/)
    expect(consulta).not.toMatch(/DELETE|UPDATE|INSERT/)
    expect(valores).toEqual([7, 'docente-1'])
  })

  it('dos alumnos con el mismo nombre son dos: los miembros se cuentan por cuenta y del nombre salen solo los que no coinciden', async () => {
    sql.mockResolvedValue([{ tareas: 0, grupos: 1, alumnos: 2, modalidad: null }])
    await contenidoDeLaMateria(7, 'docente-1')
    const consulta = (sql.mock.calls[0][0] as TemplateStringsArray).join('?').replace(/\s+/g, ' ')
    expect(consulta).toContain('COUNT(DISTINCT m.user_id)')
    expect(consulta).toContain('COUNT(DISTINCT lower(trim(i.nombre)))')
    expect(consulta).toMatch(/NOT EXISTS \(.*lower\(trim\(m\.display_name\)\) = lower\(trim\(i\.nombre\)\)/)
  })

  it('una materia ajena o que no existe no dice nada', async () => {
    sql.mockResolvedValue([])
    expect(await contenidoDeLaMateria(7, 'otra')).toBeNull()
  })
})
