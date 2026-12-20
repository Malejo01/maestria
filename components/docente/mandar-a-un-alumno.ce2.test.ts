import { describe, expect, it } from 'vitest'
import { conMateriaDelGrupo } from './mandar-a-un-alumno'

describe('CE2 · «Armarle una tarea nueva» con el grupo sabido', () => {
  it('conserva el alumno y los temas de la ficha y pone la materia del grupo', () => {
    const href = conMateriaDelGrupo('/teacher?seccion=tareas&armar=1&materia=3&alumno=u%201&temas=Ecuaciones&temas=Proporcionalidad', 7)
    const q = new URLSearchParams(href.split('?')[1])
    expect(q.get('materia')).toBe('7')
    expect(q.get('alumno')).toBe('u 1')
    expect(q.getAll('temas')).toEqual(['Ecuaciones', 'Proporcionalidad'])
  })
  it('sin alumno en el destino de la ficha, el enlace de siempre', () => {
    expect(conMateriaDelGrupo(undefined, 7)).toBe('/teacher?seccion=tareas&armar=1&materia=7')
    expect(conMateriaDelGrupo('/teacher?seccion=tareas&armar=1&materia=3', 7)).toBe('/teacher?seccion=tareas&armar=1&materia=7')
  })
})
