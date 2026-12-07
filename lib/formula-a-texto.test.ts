import { describe, expect, it } from 'vitest'
import { formulaATexto, tieneFormula } from './formula-a-texto'

const b = String.fromCharCode(92)
const frac = (x: string, y: string) => `$${b}frac{${x}}{${y}}$`

describe('AZ7b · fórmulas a texto plano', () => {
  it('lee una fracción, con llaves y sin ellas', () => {
    expect(formulaATexto(frac('a', 'b'))).toBe('a sobre b')
    expect(formulaATexto(`$${b}frac12$`)).toBe('1 sobre 2')
  })
  it('lee raíces y potencias', () => {
    expect(formulaATexto(`$${b}sqrt{x}$`)).toBe('raíz de x')
    expect(formulaATexto('$x^2$')).toBe('x al cuadrado')
    expect(formulaATexto('$x^{2}$')).toBe('x al cuadrado')
    expect(formulaATexto(`$${b}frac{x^{3}}{2}$`)).toBe('x al cubo sobre 2')
  })
  it('^{25} y ^{2n} no dan «al cuadrado»', () => {
    expect(formulaATexto('$x^{25}$')).toBe('x a la 25')
    expect(formulaATexto('$x^{2n}$')).toBe('x a la 2n')
    expect(formulaATexto('$x^{2n+1}$')).not.toContain('cuadrado')
  })
  it('lee left, right, ldots y circ; lo desconocido se omite', () => {
    expect(formulaATexto(`$${b}left( x + 1 ${b}right)$`)).toBe('( x más 1 )')
    expect(formulaATexto(`$1, 2, ${b}ldots$`)).toBe('1, 2, puntos suspensivos')
    expect(formulaATexto(`$90^${b}circ$`)).toBe('90 grados')
    expect(formulaATexto(`$90^{${b}circ}$`)).toBe('90 grados')
    expect(formulaATexto(`$${b}foo$`)).toBe('')
  })
  it('el texto de afuera queda igual', () => {
    expect(formulaATexto(`ida-y-vuelta: ${frac('1', '2')} + 2024-05-01 = listo`)).toBe('ida-y-vuelta: 1 sobre 2 + 2024-05-01 = listo')
    expect(formulaATexto(`El resultado es ${frac('1', '2')} del total`)).toBe('El resultado es 1 sobre 2 del total')
  })
  it('también entre paréntesis de LaTeX', () => {
    expect(formulaATexto(`${b}(${b}sqrt{x}${b})`)).toBe('raíz de x')
  })
  it('un $ suelto, la plata y los porcentajes no son fórmulas', () => {
    for (const t of ['Cuesta $ 500', 'Cuesta $ 500 y también $ 600', '50 %', '$5$', 'Mariana']) {
      expect(tieneFormula(t)).toBe(false)
      expect(formulaATexto(t)).toBe(t)
    }
    expect(tieneFormula(frac('a', 'b'))).toBe(true)
    expect(tieneFormula('$x^2$')).toBe(true)
  })
})
