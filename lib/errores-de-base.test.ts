import { describe, expect, it } from 'vitest'
import { faltaLaMigracion, faltaLaTabla } from './errores-de-base'

describe('errores de base (LS335)', () => {
  it('faltaLaMigracion: tabla (42P01) o columna (42703) que no existen', () => {
    expect(faltaLaMigracion({ code: '42P01' })).toBe(true)
    expect(faltaLaMigracion({ code: '42703' })).toBe(true)
    for (const e of [{ code: '23505' }, { code: '22003' }, {}, null, undefined, 'x', new Error('boom')]) expect(faltaLaMigracion(e)).toBe(false)
  })

  it('faltaLaTabla: sólo la tabla (42P01), no la columna', () => {
    expect(faltaLaTabla({ code: '42P01' })).toBe(true)
    expect(faltaLaTabla({ code: '42703' })).toBe(false)
    expect(faltaLaTabla(null)).toBe(false)
  })
})
