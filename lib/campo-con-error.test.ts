import { describe, expect, it } from 'vitest'
import { idDelError, propsDeError } from './campo-con-error'

describe('campo-con-error · LS412', () => {
  it('sin error: ni aria-invalid ni el id del error, pero conserva lo que ya lo describía', () => {
    expect(propsDeError('nombre', null)).toEqual({ 'aria-invalid': undefined, 'aria-describedby': undefined })
    expect(propsDeError('nombre', '', 'nombre-ayuda')).toEqual({ 'aria-invalid': undefined, 'aria-describedby': 'nombre-ayuda' })
  })
  it('con error: aria-invalid y el id del mensaje, después de la ayuda', () => {
    expect(propsDeError('nombre', 'Falta el nombre', 'nombre-ayuda')).toEqual({ 'aria-invalid': true, 'aria-describedby': 'nombre-ayuda nombre-error' })
    expect(idDelError('nombre')).toBe('nombre-error')
  })
  it('ignora los descritos vacíos', () => {
    expect(propsDeError('x', 'mal', undefined, false, 'x-ayuda')['aria-describedby']).toBe('x-ayuda x-error')
  })
})
