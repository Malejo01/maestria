import { describe, expect, it } from 'vitest'
import { envolverLatexSuelto } from '@/lib/escapar-latex-json'

describe('envolverLatexSuelto', () => {
  it('envuelve un comando suelto en prosa', () => {
    expect(envolverLatexSuelto('Calculá \\frac{2}{3} de 12.')).toBe('Calculá $\\frac{2}{3}$ de 12.')
  })
  it('envuelve el límite con subíndice completo', () => {
    expect(envolverLatexSuelto('Hallá \\lim_{x \\to 0} f(x).')).toBe('Hallá $\\lim_{x \\to 0}$ f(x).')
  })
  it('no toca la prosa sin barras', () => {
    const t = 'Sumá 2/3 y 1/4 y decí cuánto da.'
    expect(envolverLatexSuelto(t)).toBe(t)
  })
  it('no toca lo que ya está entre dólares', () => {
    const t = 'El valor de $\\frac{2}{3}$ es menor que $$\\frac{3}{4}$$.'
    expect(envolverLatexSuelto(t)).toBe(t)
  })
  it('no toca fórmulas con paréntesis o corchetes de LaTeX', () => {
    const t = 'Resolvé \\(\\frac{1}{2}\\) y \\[\\sqrt{4}\\].'
    expect(envolverLatexSuelto(t)).toBe(t)
  })
  it('mezcla fórmula ya envuelta y comando suelto', () => {
    expect(envolverLatexSuelto('Entre $x$ y \\sqrt{9} hay una diferencia.')).toBe('Entre $x$ y $\\sqrt{9}$ hay una diferencia.')
  })
  it('no toca barras que no son LaTeX (\\u0041, \\n)', () => {
    const t = 'En Unicode, \\u0041 representa la letra A y \\n un salto.'
    expect(envolverLatexSuelto(t)).toBe(t)
  })
  it('un tramo contiguo es una sola fórmula', () => {
    expect(envolverLatexSuelto('Calculá \\left(\\frac{1}{2}\\right) de 8.')).toBe('Calculá $\\left(\\frac{1}{2}\\right)$ de 8.')
  })
  it('no toca lo que está entre backticks', () => {
    const t = 'Escribí `\\frac{1}{2}` en el código.'
    expect(envolverLatexSuelto(t)).toBe(t)
  })
  it('con dólares desparejos no arriesga', () => {
    const t = 'Cuesta $5 y \\frac{1}{2} más.'
    expect(envolverLatexSuelto(t)).toBe(t)
  })
})
