import { describe, expect, it } from 'vitest'
import { esResultadoDeExamen, resultadoDeExamenValido, turnoDeUnaCuenta, turnoPendienteDelPortal } from './resultados-de-examen'
import type { TurnoDelCalendario } from './instituciones-calendario'

describe('COM6b · turnoPendienteDelPortal', () => {
  const FEB: TurnoDelCalendario = { tipo: 'mesa', nombre: 'Mesa de febrero 2027', desde: '2027-02-15', hasta: '2027-02-26' }
  const JUL: TurnoDelCalendario = { tipo: 'mesa', nombre: 'Mesa de julio 2027', desde: '2027-07-12', hasta: '2027-07-23' }
  const CUATRI: TurnoDelCalendario = { tipo: 'cuatrimestre', nombre: '1.er cuatrimestre', desde: '2027-03-15', hasta: '2027-07-02' }
  const cal = [FEB, JUL, CUATRI]
  const base = { calendario: cal, hoy: '2027-02-27', primerUso: '2027-02-10', contestados: [] as string[] }

  it('desde el día después del hasta, con un uso anterior y sin contestar: pide el turno', () => {
    expect(turnoPendienteDelPortal(base)).toEqual({ turno: FEB.nombre })
  })
  it('con la mesa sin terminar (el día del hasta todavía no terminó) no aparece', () => {
    expect(turnoPendienteDelPortal({ ...base, hoy: '2027-02-26' })).toBeNull()
  })
  it('sin ningún resultado, o con el primero después de la mesa, no aparece', () => {
    expect(turnoPendienteDelPortal({ ...base, primerUso: null })).toBeNull()
    expect(turnoPendienteDelPortal({ ...base, primerUso: '2027-02-27' })).toBeNull()
    expect(turnoPendienteDelPortal({ ...base, primerUso: '2027-02-26' })).toEqual({ turno: FEB.nombre })
  })
  it('sin calendario o sin mesas, no aparece (un cuatrimestre no es mesa)', () => {
    expect(turnoPendienteDelPortal({ ...base, calendario: [] })).toBeNull()
    expect(turnoPendienteDelPortal({ ...base, calendario: [CUATRI], hoy: '2027-08-01' })).toBeNull()
  })
  it('contestado el turno no vuelve; con la mesa siguiente terminada, vuelve', () => {
    expect(turnoPendienteDelPortal({ ...base, contestados: [FEB.nombre] })).toBeNull()
    expect(turnoPendienteDelPortal({ ...base, hoy: '2027-07-24', contestados: [FEB.nombre] })).toEqual({ turno: JUL.nombre })
    expect(turnoPendienteDelPortal({ ...base, hoy: '2027-07-24', contestados: [FEB.nombre, JUL.nombre] })).toBeNull()
  })
})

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
