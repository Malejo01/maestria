import { describe, expect, it } from 'vitest'
import { aulasLlevaAMisMaterias, codificarContexto, contextoDelAlumno, ENLACE_PARA_ESCRIBIR_EL_CODIGO, leerContexto } from './contexto-alumno'

describe('BJ3 · contextoDelAlumno', () => {
  it('con grupos: grupos; con materias propias además, grupos-materias (C687)', () => {
    expect(contextoDelAlumno({ grupos: true, materias: false })).toBe('grupos')
    expect(contextoDelAlumno({ grupos: true, materias: true })).toBe('grupos-materias')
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

describe('BK7 · aulasLlevaAMisMaterias', () => {
  const base = { cuenta: true, cantidadDeGrupos: 0, tieneMaterias: true }
  it('sin grupo y con materias: redirige', () => expect(aulasLlevaAMisMaterias(base)).toBe(true))
  it('con grupos, sin materias, o invitado: no', () => {
    expect(aulasLlevaAMisMaterias({ ...base, cantidadDeGrupos: 1 })).toBe(false)
    expect(aulasLlevaAMisMaterias({ ...base, tieneMaterias: false })).toBe(false)
    expect(aulasLlevaAMisMaterias({ ...base, cuenta: false })).toBe(false)
  })
  it('con ?codigo no redirige, y el enlace del pie lo lleva', () => {
    expect(aulasLlevaAMisMaterias({ ...base, codigo: '1' })).toBe(false)
    expect(aulasLlevaAMisMaterias({ ...base, codigo: '' })).toBe(true)
    expect(ENLACE_PARA_ESCRIBIR_EL_CODIGO).toContain('codigo=1')
  })
})
