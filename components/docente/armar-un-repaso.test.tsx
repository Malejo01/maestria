// @vitest-environment jsdom
/** L62 (ux73-1) · La fila de «Esta semana» que dice qué le falta, con su «Armar un repaso» (el destino de «Armar tarea» en Alumnos). */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { materiaDelTemaFlojo, rutaParaArmarTarea } from '@/lib/alumnos-docente'
import { resumenDeLaSemana, type AlumnoDeLaSemana } from '@/lib/esta-semana'
import { EstaSemana } from './esta-semana'

afterEach(cleanup)

const alumno = (extra: Partial<AlumnoDeLaSemana>): AlumnoDeLaSemana => ({ nombre: 'Sofía B', intentos: 1, ejercicios: 0, correctas: 0, calificadas: 0, temaMasFlojo: 'Ángulos exteriores', ...extra })
const montar = (...alumnos: AlumnoDeLaSemana[]) =>
  render(<EstaSemana lectura={{ datos: { resumen: resumenDeLaSemana(alumnos), ultimaTarea: null, programaPendiente: null, examenes: [], cursos: [] }, fallo: false, leer: async () => {} }} modalidad="particular" />)
const enlaces = () => screen.queryAllByRole('link', { name: /Armar un repaso/ })

describe('Armar un repaso', () => {
  it('lleva al armado con la materia del tema', () => {
    montar(alumno({ materiaParaArmar: 7 }))
    expect(enlaces()).toHaveLength(1)
    expect(enlaces()[0].getAttribute('href')).toBe('/teacher?seccion=tareas&armar=1&materia=7')
    expect(enlaces()[0].getAttribute('aria-label')).toContain('Sofía B')
  })
  it('sin saber la materia, la elige la docente', () => {
    montar(alumno({ materiaParaArmar: null }))
    expect(enlaces()[0].getAttribute('href')).toBe('/teacher?seccion=tareas&armar=1')
  })
  it('sin tema flojo no hay botón', () => {
    montar(alumno({ temaMasFlojo: null }))
    expect(enlaces()).toHaveLength(0)
  })
})

describe('el destino, el mismo que en Alumnos', () => {
  it('la ruta', () => {
    expect(rutaParaArmarTarea(3)).toBe('/teacher?seccion=tareas&armar=1&materia=3')
    expect(rutaParaArmarTarea(null)).toBe('/teacher?seccion=tareas&armar=1')
  })
  it('la materia: la única si el tema es de ella; con varias, la del tema', () => {
    const lengua = { id: 1, nombre: 'Lengua' }
    const mate = { id: 2, nombre: 'Matemática' }
    expect(materiaDelTemaFlojo({ materias: [mate] })).toBe(2)
    expect(materiaDelTemaFlojo({ materias: [lengua, mate], temaMasFlojoMateria: 'Matemática', temaMasFlojoMateriaId: 2 })).toBe(2)
    expect(materiaDelTemaFlojo({ materias: [lengua, mate] })).toBeNull()
  })
})
