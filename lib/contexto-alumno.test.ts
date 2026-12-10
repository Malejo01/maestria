import { describe, expect, it } from 'vitest'
import { codificarContexto, contextoDelAlumno, leerContexto } from './contexto-alumno'

describe('BJ3 · contextoDelAlumno', () => {
  it('con grupos: grupos, tenga o no materias', () => {
    expect(contextoDelAlumno({ grupos: true, materias: false })).toBe('grupos')
    expect(contextoDelAlumno({ grupos: true, materias: true })).toBe('grupos')
  })
  it('sin grupos y con materias: materias', () => {
    expect(contextoDelAlumno({ grupos: false, materias: true })).toBe('materias')
  })
  it('sin nada: nada', () => {
    expect(contextoDelAlumno({ grupos: false, materias: false })).toBe('nada')
  })
})

describe('BJ3 · la cookie', () => {
  it('ida y vuelta', () => {
    expect(leerContexto(codificarContexto('u-1', 'materias'), 'u-1')).toBe('materias')
  })
  it('de otra cuenta, vacía o rota: null (la barra queda como hoy)', () => {
    expect(leerContexto(codificarContexto('u-1', 'materias'), 'u-2')).toBeNull()
    expect(leerContexto(undefined, 'u-1')).toBeNull()
    expect(leerContexto('materias', 'u-1')).toBeNull()
    expect(leerContexto('otra.u-1', 'u-1')).toBeNull()
    expect(leerContexto('materias.u-1', null)).toBeNull()
  })
})
