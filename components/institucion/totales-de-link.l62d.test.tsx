// @vitest-environment jsdom
/** ux70 · El vacío de los totales dice qué falta, sin decir cuántos comparten. */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { CURSOS_MINIMOS, UMBRAL_DE_ALUMNOS } from '@/lib/instituciones'
import { INSTITUCION } from '@/lib/textos'
import { TotalesDeLink } from './totales-de-link'

const FALTA = `Los totales aparecen cuando al menos ${CURSOS_MINIMOS} cursos tengan, cada uno, ${UMBRAL_DE_ALUMNOS} o más alumnos que compartan su avance.`
const ARMAR = 'Cada docente crea su curso y les pasa el link a sus alumnos.'
const vacio = (abiertos: number) => render(<TotalesDeLink totales={{ abiertos, alumnos: null, practicas: null, promedio: null }} />).container.textContent!

afterEach(cleanup)

describe('ux70 · vacío de los totales', () => {
  it('el umbral es el real: 3 cursos de 5', () => {
    expect([CURSOS_MINIMOS, UMBRAL_DE_ALUMNOS]).toEqual([3, 5])
  })
  it('con cursos: la línea de Mauro y debajo qué falta, sin la de crear cursos', () => {
    const texto = vacio(2)
    expect(texto).toContain(INSTITUCION.coordinacion.totalesDeLink.vacio + FALTA)
    expect(texto).not.toContain(ARMAR)
  })
  it('sin cursos abiertos: además, cómo aparecen', () => {
    expect(vacio(0)).toContain(FALTA + ARMAR)
  })
  it('con totales no dice nada de esto', () => {
    const texto = render(<TotalesDeLink totales={{ abiertos: 3, alumnos: 15, practicas: 30, promedio: 7 }} />).container.textContent!
    expect(texto).not.toContain('Los totales aparecen')
    expect(texto).not.toContain(ARMAR)
  })
})
