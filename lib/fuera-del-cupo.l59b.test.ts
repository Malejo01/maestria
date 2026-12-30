import { describe, expect, it } from 'vitest'
import { quienesQuedanAfuera } from '@/lib/fuera-del-cupo'

const miembro = (userId: string, dia: number, grupoId = 1, nombre = userId) => ({
  userId,
  nombre,
  grupoId,
  seSumoEl: `2026-03-${String(dia).padStart(2, '0')}T12:00:00.000Z`,
})
const invitacion = (id: number, nombre: string, dia: number, grupoId = 1) => ({
  id,
  nombre,
  grupoId,
  creadaEl: `2026-03-${String(dia).padStart(2, '0')}T12:00:00.000Z`,
})
const afuera = (r: ReturnType<typeof quienesQuedanAfuera>, grupo = 1) => r.porGrupo.get(grupo) ?? { userIds: [], invitacionIds: [] }

describe('L59 (O3): quiénes quedan fuera del cupo', () => {
  it('dentro del cupo, nadie', () => {
    const r = quienesQuedanAfuera({ miembros: [miembro('a', 1), miembro('b', 2)], invitaciones: [] }, { cupo: 2 })
    expect(r.personas).toBe(0)
    expect(r.porGrupo.size).toBe(0)
  })

  it('entran los primeros por fecha de llegada; las invitaciones sin usar ocupan lugar', () => {
    const r = quienesQuedanAfuera(
      { miembros: [miembro('c', 5), miembro('a', 1)], invitaciones: [invitacion(7, 'Zoe', 3), invitacion(8, 'Teo', 9)] },
      { cupo: 2 },
    )
    expect(afuera(r)).toEqual({ userIds: ['c'], invitacionIds: [8] })
    expect(r.personas).toBe(2)
  })

  it('la llegada es la más vieja entre la membresía y su invitación', () => {
    const r = quienesQuedanAfuera(
      { miembros: [miembro('tarde', 20, 1, 'Ana'), miembro('b', 10)], invitaciones: [invitacion(1, 'ana', 2)] },
      { cupo: 1 },
    )
    expect(afuera(r)).toEqual({ userIds: ['b'], invitacionIds: [] })
  })

  it('cuenta por persona: dos grupos es un lugar, y queda afuera en los dos', () => {
    const r = quienesQuedanAfuera(
      { miembros: [miembro('a', 1), miembro('b', 8, 1), miembro('b', 9, 2), miembro('c', 2, 2)], invitaciones: [] },
      { cupo: 2 },
    )
    expect(afuera(r, 1).userIds).toEqual(['b'])
    expect(afuera(r, 2).userIds).toEqual(['b'])
    expect(r.personas).toBe(1)
  })

  it('desempata por id', () => {
    const r = quienesQuedanAfuera({ miembros: [miembro('b', 1), miembro('a', 1)], invitaciones: [] }, { cupo: 1 })
    expect(afuera(r).userIds).toEqual(['b'])
  })

  it('no cuenta los de ejemplo ni la invitación de quien fue quitado', () => {
    const r = quienesQuedanAfuera(
      {
        miembros: [{ ...miembro('falso', 1), ejemplo: true }, miembro('a', 4)],
        invitaciones: [invitacion(1, 'Leo', 1)],
        quitados: [{ nombre: 'Leo', grupoId: 1 }],
      },
      { cupo: 1 },
    )
    expect(r.personas).toBe(0)
  })

  it('en Aula, el mismo orden dentro de cada curso', () => {
    const r = quienesQuedanAfuera(
      { miembros: [miembro('a', 1), miembro('b', 2), miembro('c', 3), miembro('d', 4, 2)], invitaciones: [] },
      { cupo: 4, porCurso: 2 },
    )
    expect(afuera(r, 1).userIds).toEqual(['c'])
    expect(afuera(r, 2).userIds).toEqual([])
  })

  it('en Aula, además, el total de los cursos pagos', () => {
    const r = quienesQuedanAfuera(
      { miembros: [miembro('a', 1), miembro('b', 2), miembro('c', 3, 2), miembro('d', 4, 2)], invitaciones: [] },
      { cupo: 2, porCurso: 2 },
    )
    expect(afuera(r, 2).userIds).toEqual(['c', 'd'])
    expect(r.personas).toBe(2)
  })

  it('sin tope, nadie', () => {
    expect(quienesQuedanAfuera({ miembros: [miembro('a', 1)], invitaciones: [] }, { cupo: null }).personas).toBe(0)
  })
})
