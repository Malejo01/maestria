import { describe, expect, it } from 'vitest'

import { bancoEnArmarPrendido, FUENTE_POR_DEFECTO, repartoDeArmar, VARIABLE_DEL_BANCO_EN_ARMAR } from './programas-compartidos-banco-armar'

/** L11-1 · El reparto entre el banco del programa y la IA al armar una tarea. */
const base = { cantidad: 10, manuales: 0, disponibles: 4, minimo: 1 }

describe('bancoEnArmarPrendido', () => {
  it('pide las dos variables en 1', () => {
    expect(VARIABLE_DEL_BANCO_EN_ARMAR).toBe('MAESTRIA_BANCO_EN_ARMAR')
    expect(bancoEnArmarPrendido({ MAESTRIA_BANCO_DEL_PROGRAMA: '1', MAESTRIA_BANCO_EN_ARMAR: '1' })).toBe(true)
    expect(bancoEnArmarPrendido({ MAESTRIA_BANCO_DEL_PROGRAMA: '1' })).toBe(false)
    expect(bancoEnArmarPrendido({ MAESTRIA_BANCO_EN_ARMAR: '1' })).toBe(false)
    expect(bancoEnArmarPrendido({ MAESTRIA_BANCO_DEL_PROGRAMA: '1', MAESTRIA_BANCO_EN_ARMAR: 'true' })).toBe(false)
  })
})

describe('repartoDeArmar', () => {
  it('por defecto es «Mezcla»', () => expect(FUENTE_POR_DEFECTO).toBe('mezcla'))

  it('mezcla: primero el banco y la IA solo las que faltan', () => {
    expect(repartoDeArmar({ ...base, fuente: 'mezcla' })).toEqual({ delPrograma: 4, ia: 6, sinIA: false, alcanza: true, llegaAlMinimo: true })
    expect(repartoDeArmar({ ...base, fuente: 'mezcla', disponibles: 30 })).toEqual({ delPrograma: 10, ia: 0, sinIA: true, alcanza: true, llegaAlMinimo: true })
  })

  it('las elegidas a mano cuentan en la cantidad', () => {
    expect(repartoDeArmar({ ...base, fuente: 'mezcla', manuales: 7 })).toMatchObject({ delPrograma: 3, ia: 0, sinIA: true })
    expect(repartoDeArmar({ ...base, fuente: 'ia', manuales: 12 })).toMatchObject({ delPrograma: 0, ia: 0, sinIA: true, alcanza: true })
  })

  it('solo del banco: nunca IA, y avisa si no alcanza', () => {
    expect(repartoDeArmar({ ...base, fuente: 'solo' })).toEqual({ delPrograma: 4, ia: 0, sinIA: true, alcanza: false, llegaAlMinimo: true })
    expect(repartoDeArmar({ ...base, fuente: 'solo', minimo: 5 }).llegaAlMinimo).toBe(false)
    expect(repartoDeArmar({ ...base, fuente: 'solo', minimo: 5, manuales: 1 }).llegaAlMinimo).toBe(true)
    expect(repartoDeArmar({ ...base, fuente: 'solo', disponibles: 10 }).alcanza).toBe(true)
  })

  it('con IA: nada del banco', () => {
    expect(repartoDeArmar({ ...base, fuente: 'ia' })).toEqual({ delPrograma: 0, ia: 10, sinIA: false, alcanza: true, llegaAlMinimo: true })
  })

  it('los números raros cuentan como 0', () => {
    expect(repartoDeArmar({ fuente: 'mezcla', cantidad: 5, manuales: -2, disponibles: Number.NaN, minimo: 0 })).toMatchObject({ delPrograma: 0, ia: 5 })
  })
})
