import { beforeEach, describe, expect, it, vi } from 'vitest'

/** EQB36.1b · Un intento sin nada calificado guarda 0: cuenta como hecho, pero no entra en la nota ni en el promedio. */
const m = vi.hoisted(() => ({ textos: [] as string[], filas: [] as Record<string, unknown>[] }))
vi.mock('@/lib/db', () => ({
  sql: (partes: TemplateStringsArray) => {
    m.textos.push(partes.join('?').replace(/\s+/g, ' '))
    return Promise.resolve(m.filas)
  },
}))

import { getClassroomMembers } from './classrooms-server'
import { practicasExtraDelGrupo } from './practica-extra-server'
import { resumenDePracticasExtra } from './practica-extra'

beforeEach(() => {
  m.textos = []
  m.filas = []
})

describe('EQB36.1b · promedios', () => {
  it('los miembros del grupo: el promedio deja afuera lo sin calificar', async () => {
    await getClassroomMembers(1)
    expect(m.textos[0]).toContain('AVG(a.score) FILTER (WHERE a.total_questions > COALESCE(a.ungraded_answers, 0) AND')
  })

  it('las prácticas extra: la pendiente se cuenta y no promedia', async () => {
    m.filas = [{ user_id: 'ana', score: null }, { user_id: 'ana', score: '8.00' }, { user_id: 'beto', score: null }]
    const r = await practicasExtraDelGrupo(1)
    expect(r.get('ana')).toEqual({ cantidad: 2, promedio: 8 })
    expect(r.get('beto')).toEqual({ cantidad: 1, promedio: null })
    expect(m.textos[0]).toContain('CASE WHEN t.total_questions > COALESCE(t.ungraded_answers, 0) THEN t.score END AS score')
  })

  it('resumenDePracticasExtra sin ninguna nota', () => {
    expect(resumenDePracticasExtra([null, null])).toEqual({ cantidad: 2, promedio: null })
  })
})
