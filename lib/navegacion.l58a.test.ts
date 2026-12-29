/**
 * L58 · C687 — Quien tiene materias de «Me preparo solo» va con «Practicar» a ellas. Sin materias propias, como siempre.
 */
import { describe, expect, it } from 'vitest'
import { entradaActiva, resolverCaparazon } from './navegacion'
import { codificarContexto, contextoDelAlumno, leerContexto, type ContextoAlumno } from './contexto-alumno'

const practicar = (contextoAlumno: ContextoAlumno | null, pathname = '/aulas', rol: 'ALUMNO' | 'DOCENTE' = 'ALUMNO') =>
  resolverCaparazon({ rol, esInvitado: false, contextoAlumno }, pathname).entradas.find((e) => e.id === 'practicar')!.href

describe('C687 · «Practicar»', () => {
  it('con materias propias (con o sin grupo) lleva a «Me preparo solo»', () => {
    expect(practicar(contextoDelAlumno({ grupos: false, materias: true }))).toBe('/autodidacta?practicar=1')
    expect(practicar(contextoDelAlumno({ grupos: true, materias: true }))).toBe('/autodidacta?practicar=1')
  })

  it('sin materias propias, como siempre: la alumna de un aula, quien no tiene nada (también parada en /autodidacta) y sin dato', () => {
    expect(practicar(contextoDelAlumno({ grupos: true, materias: false }))).toBe('/practicar')
    expect(practicar(contextoDelAlumno({ grupos: false, materias: false }))).toBe('/practicar')
    expect(practicar('nada', '/autodidacta')).toBe('/practicar')
    expect(practicar(null)).toBe('/practicar')
  })

  it('la docente en vista previa no cambia', () => {
    expect(practicar(null, '/aulas', 'DOCENTE')).toBe('/practicar')
  })

  it('con grupo y materias la primera pestaña sigue siendo «Mis tareas», y en la materia queda marcada «Practicar»', () => {
    const conLasDos = contextoDelAlumno({ grupos: true, materias: true })
    expect(resolverCaparazon({ rol: 'ALUMNO', esInvitado: false, contextoAlumno: conLasDos }, '/aulas').entradas[0].href).toBe('/aulas')
    expect(entradaActiva('alumno', '/autodidacta/7', null, { contextoAlumno: conLasDos })).toBe('practicar')
    expect(leerContexto(codificarContexto('u-1', conLasDos), 'u-1')).toBe(conLasDos)
  })
})
