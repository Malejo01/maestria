import { describe, expect, it } from 'vitest'
import { armarAlumnoDelCurso, type AlumnoDelCursoCrudo } from './vista-del-curso'
import { CURSOS_INSTITUTO, SEGUIMIENTO_CURSO } from './textos'

/** L55 · C669, C671, C672 y C673b. Datos ficticios. */
const unidades = [{ nombre: 'Funciones', temas: ['Dominio', 'Lineales', 'Cuadráticas'] }]
const alumno = (extra: Partial<AlumnoDelCursoCrudo>): AlumnoDelCursoCrudo => ({ materiaId: 1, nombre: 'Ana', practicas: 0, tramo: 'sin_actividad', porTema: [], compartir: true, compartidoEn: null, retiradoEn: null, version: null, ...extra })
const una = (tema: string, correctas: number) => ({ tema, correctas, total: 1 })

describe('C671 · con una respuesta por tema', () => {
  it('cuenta los temas sin datos; la regla no cambia', () => {
    const a = armarAlumnoDelCurso(unidades, alumno({ practicas: 1, porTema: [una('Dominio', 1), una('Lineales', 0)] }))
    expect(a).toMatchObject({ bien: 0, regular: 0, flojos: 1, sinDatos: 2 })
  })
  it('con todos los temas con nivel, no hay «sin datos»', () => {
    const a = armarAlumnoDelCurso(unidades, alumno({ practicas: 1, porTema: ['Dominio', 'Lineales', 'Cuadráticas'].map((tema) => ({ tema, correctas: 2, total: 2 })) }))
    expect(a.sinDatos).toBeUndefined()
  })
})

describe('C672 · sin prácticas: se dice solo lo que hizo', () => {
  it.each([
    ['solo el diagnóstico', { diagnosticos: 1 }, 'diagnostico'],
    ['solo simulacros', { simulacros: 2 }, 'simulacro'],
    ['las dos cosas', { diagnosticos: 1, simulacros: 1 }, 'otro'],
    ['nada', { diagnosticos: 0, simulacros: 0 }, undefined],
    ['con una práctica', { practicas: 1, diagnosticos: 1 }, undefined],
  ])('%s', (_caso, extra, esperado) => {
    expect(armarAlumnoDelCurso(unidades, alumno(extra)).soloHizo).toBe(esperado)
  })
})

describe('los textos que aprobó el consejo (L55)', () => {
  it('C669 y C673b', () => {
    expect(CURSOS_INSTITUTO.docente.detalle).toBe('Armá un curso sobre un programa de tu instituto y pasales el link a tus alumnos. Para sumarse entran con una cuenta de Google, y ellos deciden si comparten su avance con vos.')
    expect(SEGUIMIENTO_CURSO.sinCursosAbiertos.titulo).toBe('No tenés cursos abiertos')
  })
})
