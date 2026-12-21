import { describe, expect, it } from 'vitest'
import { alternarTipo, esSoloLaDeDefecto } from './seleccion-de-tipos'

describe('BO4 · alternarTipo', () => {
  it('intacto: el primer toque en otro tipo reemplaza al de defecto', () => {
    expect(alternarTipo(['multiple_choice'], 'true_false', true)).toEqual({ siguiente: ['true_false'], reemplazo: true })
  })
  it('intacto: tocar el de defecto no cambia nada (nunca queda vacío)', () => {
    expect(alternarTipo(['multiple_choice'], 'multiple_choice', true)).toEqual({ siguiente: ['multiple_choice'], reemplazo: false })
  })
  it('ya tocado: suma y quita como siempre', () => {
    expect(alternarTipo(['true_false'], 'numeric', false)).toEqual({ siguiente: ['true_false', 'numeric'], reemplazo: false })
    expect(alternarTipo(['true_false', 'numeric'], 'true_false', false)).toEqual({ siguiente: ['numeric'], reemplazo: false })
    expect(alternarTipo(['numeric'], 'numeric', false).siguiente).toEqual(['numeric'])
  })
  it('esSoloLaDeDefecto', () => {
    expect(esSoloLaDeDefecto(['multiple_choice'], ['multiple_choice'])).toBe(true)
    expect(esSoloLaDeDefecto(['multiple_choice', 'essay'], ['multiple_choice'])).toBe(false)
    expect(esSoloLaDeDefecto(['essay'], ['multiple_choice'])).toBe(false)
  })
})

describe('BW2 · alternarTipo con permiteVacio', () => {
  it('por defecto el último tipo no se puede sacar', () => {
    expect(alternarTipo(['true_false'], 'true_false', false).siguiente).toEqual(['true_false'])
  })
  it('con permiteVacio se puede destildar todo', () => {
    expect(alternarTipo(['true_false'], 'true_false', false, true).siguiente).toEqual([])
    expect(alternarTipo([], 'numeric', false, true).siguiente).toEqual(['numeric'])
  })
})
