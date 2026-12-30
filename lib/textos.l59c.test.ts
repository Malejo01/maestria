/** L59 · Los textos de K5, K8, K12, K18 y K19. */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CURSOS_INSTITUTO, INSTITUCION, PLAN, PORTAL } from './textos'

describe('K5 · los tres textos de privacidad de la coordinación', () => {
  it('quedan aprobados, tal cual', () => {
    expect(INSTITUCION.unirse.coordinacion.detalle).toBe('Vas a poder invitar y quitar docentes y ver los totales del instituto, sin nombres de alumnos ni sus respuestas.')
    expect(INSTITUCION.unirse.detalleTotales).toBe('De los cursos con link ve solo totales, sin nombres de alumnos.')
    expect(INSTITUCION.coordinacion.detalleConTotales).toBe('Los grupos y los cursos con link de tus docentes, en conjunto. Solo totales: nunca nombres de alumnos ni sus respuestas.')
  })

  it('ya no hay nada de eso esperando a Mauro', () => {
    expect(readFileSync('lib/textos.ts', 'utf8')).not.toContain('Borrador L57 (privacidad')
  })
})

describe('K8 · el diálogo de cerrar un curso', () => {
  it('ya no dice que deja de contar', () => {
    expect(CURSOS_INSTITUTO.docente.cerrar.sigueContando).toBe('La coordinación lo sigue contando en sus totales, marcado como cerrado.')
  })
})

describe('K12 · los que quedan fuera del cupo', () => {
  it('en singular y en plural', () => {
    const c = CURSOS_INSTITUTO.docente.cerrar
    expect(c.fueraDelCupo(1)).toBe('1 alumno queda fuera del cupo.')
    expect(c.fueraDelCupo(4)).toBe('4 alumnos quedan fuera del cupo.')
  })
})

describe('K18 · qué es un bloque', () => {
  it('con el número real del plan', () => {
    expect(PLAN.limite.detalleCuestionarios(10, 1, 5)).toBe('El plan gratis arma hasta 10 tareas cada 30 días. Con 1 bloque (el plan pago para hasta 5 alumnos en total) armás sin ese tope.')
    expect(PLAN.limite.detalleCuestionarios(10, null)).toBe('El plan gratis arma hasta 10 tareas cada 30 días.')
  })
})

describe('K19 · la portada del portal', () => {
  it('el texto aprobado', () => {
    expect(PORTAL.portada.sinCuenta).toBe('Elegí tu materia y respondé preguntas de su programa, con la explicación de cada una. No hace falta cuenta.')
    expect(readFileSync('lib/textos.ts', 'utf8')).toMatch(/Aprobado por Mauro \(K19\)\. \*\/\s+sinCuenta:/)
  })
})
