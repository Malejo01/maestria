import { describe, expect, it } from 'vitest'
import { confirmablesDelGrupo, type EstadoDeLaCorta } from './cortas-revisadas'

type R = { id: number; estado: EstadoDeLaCorta; correcta: boolean | null; ia: { isCorrect: boolean } | null }
const pendiente = (id: number, ia: R['ia']): R => ({ id, estado: ia ? 'ia' : 'sin-calificar', correcta: ia ? ia.isCorrect : null, ia })

describe('CP3 · confirmablesDelGrupo', () => {
  const grupo: R[] = [
    // Con la IA en bien no espera revisión (correcta = true): solo cuenta si no quedó correcta o está sin calificar.
    pendiente(1, { isCorrect: false }),
    pendiente(2, { isCorrect: false }),
    { id: 3, estado: 'ia', correcta: false, ia: { isCorrect: true } },
    pendiente(4, null),
    { id: 5, estado: 'revisada', correcta: false, ia: { isCorrect: false } },
  ]

  it('de las pendientes con dato de la IA salen las confirmables, con su valoración y los conteos', () => {
    const r = confirmablesDelGrupo(grupo)
    expect(r.items.map((i) => [i.respuesta.id, i.valoracion])).toEqual([
      [1, 'mal'],
      [2, 'mal'],
      [3, 'bien'],
    ])
    expect(r.conteo).toEqual({ bien: 1, mal: 2 })
  })

  it('una revisada por la docente o sin dato de la IA no entra, y nunca sale «parcial»', () => {
    const r = confirmablesDelGrupo(grupo)
    expect(r.items.some((i) => i.respuesta.id === 4 || i.respuesta.id === 5)).toBe(false)
    expect(r.items.every((i) => i.valoracion === 'bien' || i.valoracion === 'mal')).toBe(true)
  })

  it('sin confirmables devuelve vacío', () => {
    expect(confirmablesDelGrupo([])).toEqual({ items: [], conteo: { bien: 0, mal: 0 } })
  })

  it('no muta la entrada', () => {
    const copia = JSON.parse(JSON.stringify(grupo))
    confirmablesDelGrupo(grupo)
    expect(grupo).toEqual(copia)
  })
})
