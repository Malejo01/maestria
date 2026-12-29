import { describe, expect, it } from 'vitest'
import { copiaParaTarea } from './banco-copia'

describe('copiaParaTarea', () => {
  it('saca el id y la marca "revisar" y deja el resto', () => {
    expect(copiaParaTarea({ id: 7, revisar: true, question: '¿?', options: ['a'] })).toEqual({ question: '¿?', options: ['a'] })
  })

  it('la marca «no cuenta» de una tarea rendida no viaja a la nueva (EQE5.2)', () => {
    expect(copiaParaTarea({ id: 7, noCuenta: true, question: '¿?' })).toEqual({ question: '¿?' })
  })

  it('es independiente de la guardada: cambiar la copia no toca el original', () => {
    const guardada = { id: 1, options: ['a', 'b'], pairs: { x: 1 } }
    const copia = copiaParaTarea(guardada)
    ;(copia.options as string[]).push('c')
    expect(guardada.options).toEqual(['a', 'b'])
    expect(copia.options).not.toBe(guardada.options)
  })

  it('sin id ni revisar no falla', () => {
    expect(copiaParaTarea({ question: 'q' })).toEqual({ question: 'q' })
  })
})
