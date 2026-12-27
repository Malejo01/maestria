import { describe, expect, it } from 'vitest'
import { partirFormulas } from './partir-formulas'

const formulas = (t: string) => partirFormulas(t).filter((p) => p.formula).map((p) => p.texto)

describe('EQD5.2 · las fórmulas de lo que escribió el alumno', () => {
  it('encuentra las que son fórmula', () => {
    expect(formulas('El área es $\\frac{a}{b}$ y $x^2$, con $x$ positivo.')).toEqual(['$\\frac{a}{b}$', '$x^2$', '$x$'])
    expect(formulas('$$a = b + c$$')).toEqual(['$$a = b + c$$'])
  })

  it.each([
    'Gasté $5 y después $10 más.',
    'Cuesta $ 20',
    'Entre $100-$200',
    'El precio va de $3.50\na $4 por unidad$',
    'Son $5+$3',
    'Escribí \\$x\\$ como texto',
    'Un $hola que tal$ cualquiera',
    'Uno solo: $',
  ])('deja como texto %j', (t) => {
    expect(formulas(t)).toEqual([])
  })

  it('sin perder ni cambiar nada: los pedazos juntos son el texto', () => {
    const t = 'Primero $x^2$.\nDespués: 3.5 y $5 más.\n\n$$y=1$$ fin'
    expect(partirFormulas(t).map((p) => p.texto).join('')).toBe(t)
  })
})
