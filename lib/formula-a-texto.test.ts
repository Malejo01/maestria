import { describe, expect, it } from 'vitest'
import { formulaATexto, tieneFormula } from './formula-a-texto'

describe('AZ7b · fórmulas a texto plano', () => {
  it('lee una fracción', () => {
    expect(formulaATexto('$\\frac{a}{b}$')).toBe('a sobre b')
  })
  it('lee raíces y potencias', () => {
    expect(formulaATexto('$\\sqrt{x}$')).toBe('raíz de x')
    expect(formulaATexto('$x^2$')).toBe('x al cuadrado')
    expect(formulaATexto('$\\frac{x^{3}}{2}$')).toBe('x al cubo sobre 2')
  })
  it('deja el texto común y no devuelve vacío ante una orden desconocida', () => {
    expect(formulaATexto('El resultado es $\\frac{1}{2}$ del total')).toBe('El resultado es 1 sobre 2 del total')
    expect(formulaATexto('$\\foo$')).toBe('foo')
  })
  it('detecta si hay fórmula', () => {
    expect(tieneFormula('$\\frac{a}{b}$')).toBe(true)
    expect(tieneFormula('Mariana')).toBe(false)
  })
})
