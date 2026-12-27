import { describe, expect, it } from 'vitest'
import { textoLegible, textosLegibles } from './formula-legible'

/** EQD7.1 · Donde no se puede dibujar (un `<option>`, lo que oye un lector de pantalla): texto, nunca algo falso. */
const casos: [string, string][] = [
  ['La mitad', 'La mitad'],
  ['$\\frac{1}{2}$', '1/2'],
  ['$\\dfrac{3}{4}$ de la pizza', '3/4 de la pizza'],
  ['$\\frac12$', '1/2'],
  ['$x^2$', 'x²'],
  ['$x^{10}$', 'x¹⁰'],
  ['$10^{-3}$', '10⁻³'],
  ['$2^{n+1}$', '2ⁿ⁺¹'],
  ['$a^{1/2}$', 'a^(1/2)'],
  ['$\\sqrt{2}$', '√2'],
  ['$\\sqrt{a+b}$', '√(a+b)'],
  ['$\\sqrt[3]{8}$', '∛8'],
  ['$\\sqrt{2}x$', '√2·x'],
  ['$\\sqrt{x}^2$', '(√x)²'],
  ['$\\frac{a+b}{c}$', '(a+b)/c'],
  ['$\\frac{1}{2x}$', '1/(2x)'],
  ['$\\frac{1}{2}x$', '(1/2)x'],
  ['$x\\frac{1}{2}$', 'x(1/2)'],
  ['$1\\frac{1}{2}$', '1 1/2'],
  ['$\\left(\\frac{1}{2}\\right)^2$', '(1/2)²'],
  ['$\\frac{1}{2}^2$', '(1/2)²'],
  ['$6 \\div \\frac{1}{2}$', '6 ÷ (1/2)'],
  ['$\\frac{\\frac{1}{2}}{3}$', '(1/2)/3'],
  ['$-\\frac{1}{2}$', '-1/2'],
  ['$2 \\times 3 \\leq 7$', '2 × 3 ≤ 7'],
  ['$2\\pi r$', '2πr'],
  ['$90^\\circ$', '90°'],
  ['$x_1$', 'x₁'],
  ['$\\sin x$', 'sin x'],
  ['$0{,}5$ y $0.25$', '0,5 y 0,25'],
  ['$0,\\overline{3}$', '0,3̅'],
  ['$$50\\%$$', '50%'],
  ['Cuesta $5 y sobra', 'Cuesta $5 y sobra'],
  // Lo que no se sabe convertir queda como estaba escrito, sin los «$»: no es falso.
  ['$\\begin{pmatrix}1&2\\end{pmatrix}$', '$\\begin{pmatrix}1&2\\end{pmatrix}$'],
  ['$\\binom{4}{2}$', '\\binom{4}{2}'],
]

describe('textoLegible', () => {
  it.each(casos)('%s', (entrada, salida) => expect(textoLegible(entrada)).toBe(salida))
})

describe('textosLegibles · dos opciones distintas no se leen igual', () => {
  it('las que coinciden se numeran; las demás no cambian', () => {
    expect(textosLegibles(['$\\frac{1}{2}$', '1/2', '$x^2$'])).toEqual(['1/2 — opción 1', '1/2 — opción 2', 'x²'])
  })
  it('la misma dos veces no se numera', () => {
    expect(textosLegibles(['1/2', '1/2'])).toEqual(['1/2', '1/2'])
  })
})
