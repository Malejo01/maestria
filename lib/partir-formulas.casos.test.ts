import { describe, expect, it } from 'vitest'
import { partirFormulas } from './partir-formulas'

const formulas = (t: string) => partirFormulas(t).filter((p) => p.formula).map((p) => p.texto)

describe('EQD5.2 revisión 2 · lo que es fórmula', () => {
  it.each([
    '$(1, 2)$', '$[0, 1]$', '$(x)$', '$[x]$', "$f'(x)$", "$y'$", '$sen(x)$', '$f(g(x))$', '$||v||$', '$a|b$', '$90°$', '$2,5$', '$100$', '$3\\%$',
    '$1:2$', '$x, y$', '$a, b, c$', '$abc$', '$ABC$', '$ x + 1 $', '$x+1 $', '$\nx^2\n$', '$\\text{área total} = 5$', '$\\lim_{x \\to 0} x$', '$log(x) + máx(a, b)$',
  ])('%j', (t) => {
    expect(formulas(t)).toEqual([t])
  })

  it.each([
    ['$x^2$$y^2$', ['$x^2$', '$y^2$']],
    ['$a$$b$', ['$a$', '$b$']],
    ['ángulo$\\alpha$', ['$\\alpha$']],
    ['Sale $100 y la otra $200 y $x$', ['$x$']],
  ])('%j', (t, esperadas) => {
    expect(formulas(t)).toEqual(esperadas)
    expect(partirFormulas(t).map((p) => p.texto).join('')).toBe(t)
  })

  it.each(['Sale $100 y la otra $200', '$100-$200', '$x y vos $y', 'U$S 100 - U$S 20', 'Pago $5 + IVA (en AR$)', 'Uno solo: $', 'Tengo $5 en $', 'Son $5 y $', 'Un $$ suelto'])('sigue siendo texto: %j', (t) => {
    expect(formulas(t)).toEqual([])
    expect(partirFormulas(t).map((p) => p.texto).join('')).toBe(t)
  })
})
