import { describe, expect, it } from 'vitest'
import { esResultadoDeExamen, resultadoDeExamenValido, turnoDeUnaCuenta } from './resultados-de-examen'

describe('resultados de examen (COM6a)', () => {
  it('son tres, y nada más', () => {
    for (const r of ['aprobe', 'no_aprobe', 'no_rendi']) expect(esResultadoDeExamen(r)).toBe(true)
    for (const r of ['aprobado', '', null, undefined, 3, 'APROBE']) expect(esResultadoDeExamen(r)).toBe(false)
  })

  it('el pedido solo lleva `resultado`: no se leen texto ni nota', () => {
    expect(resultadoDeExamenValido({ resultado: 'no_aprobe' })).toBe('no_aprobe')
    expect(resultadoDeExamenValido({ resultado: 'no_aprobe', nota: 4, comentario: 'x' })).toBe('no_aprobe')
    expect(resultadoDeExamenValido({ resultado: 'aprobado' })).toBeNull()
    expect(resultadoDeExamenValido(null)).toBeNull()
    expect(resultadoDeExamenValido('aprobe')).toBeNull()
    expect(resultadoDeExamenValido([])).toBeNull()
  })

  it('el turno de una cuenta es la fecha del examen (AAAA-MM-DD); sin fecha, el día de hoy', () => {
    expect(turnoDeUnaCuenta('2026-12-21', '2026-12-22')).toBe('2026-12-21')
    expect(turnoDeUnaCuenta('2026-12-21T03:00:00.000Z', '2026-12-22')).toBe('2026-12-21')
    expect(turnoDeUnaCuenta(null, '2026-12-22')).toBe('2026-12-22')
  })
})
