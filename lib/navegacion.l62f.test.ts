import { describe, expect, it } from 'vitest'
import { entradaActiva, navDelDocente, resolverCaparazon } from './navegacion'

/** L62 (ux74-2) · Quien solo tiene cursos del instituto no tiene grupos propios: su pestaña son esos cursos. */
const CURSOS = { id: 'alumnos', etiqueta: 'Cursos', href: '/teacher/institucion/cursos', icono: 'personas' }

describe('la pestaña de quien solo tiene cursos del instituto', () => {
  it.each([
    ['particular', null],
    ['curso', null],
    [null, 'ambos'],
  ] as const)('una sola, a sus cursos (modalidad %s, inicio %s)', (modalidad, inicio) => {
    const entradas = navDelDocente(modalidad, inicio, true)
    expect(entradas.map((e) => e.id)).toEqual(['hoy', 'alumnos', 'materias', 'tareas'])
    expect(entradas[1]).toEqual(CURSOS)
  })
  it('llega por resolverCaparazon', () => {
    const { entradas } = resolverCaparazon({ rol: 'DOCENTE', esInvitado: false, soloCursosDelInstituto: true }, '/teacher')
    expect(entradas[1]).toEqual(CURSOS)
  })
  it('queda marcada en sus cursos', () => {
    expect(entradaActiva('docente', '/teacher/institucion/cursos', null, { soloCursosDelInstituto: true })).toBe('alumnos')
    expect(entradaActiva('docente', '/teacher/institucion', null, { soloCursosDelInstituto: true })).toBeNull()
  })
  it('con materias propias queda igual', () => {
    expect(navDelDocente('curso')[1].href).toBe('/teacher?seccion=alumnos&vista=grupos')
    expect(navDelDocente('particular')[1].href).toBe('/teacher?seccion=alumnos&vista=alumnos')
    expect(entradaActiva('docente', '/teacher/institucion/cursos', null)).toBeNull()
  })
})

/** L63 (ux75-1) · La coordinación que no da clases no tiene listado de cursos ni de alumnos. */
describe('la barra de quien solo coordina', () => {
  it('sin «Cursos» ni «Alumnos»', () => {
    for (const modalidad of ['curso', 'particular', null] as const) expect(navDelDocente(modalidad, null, false, true).map((e) => e.id)).toEqual(['hoy', 'materias', 'tareas'])
    expect(resolverCaparazon({ rol: 'DOCENTE', esInvitado: false, soloCoordina: true }, '/teacher').entradas.map((e) => e.id)).toEqual(['hoy', 'materias', 'tareas'])
  })
})
