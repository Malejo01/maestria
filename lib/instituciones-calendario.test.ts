import { describe, expect, it } from 'vitest'
import { calendarioValido, turnoVigenteOProximo, ultimoTurnoTerminado, type TurnoDelCalendario } from '@/lib/instituciones-calendario'

const mesa = (nombre: string, desde: string, hasta: string): TurnoDelCalendario => ({ tipo: 'mesa', nombre, desde, hasta })
const cuatri = (nombre: string, desde: string, hasta: string): TurnoDelCalendario => ({ tipo: 'cuatrimestre', nombre, desde, hasta })

// Fechas inventadas: no son las del instituto.
const MESA_FEB = mesa('Mesa de febrero y marzo', '2027-02-08', '2027-03-12')
const MESA_JUL = mesa('Mesa de julio', '2027-07-05', '2027-07-16')
const CUATRI_1 = cuatri('Primer cuatrimestre', '2027-03-15', '2027-07-02')

describe('COM4b · calendarioValido', () => {
  it('acepta un calendario vacío y uno normal', () => {
    expect(calendarioValido([])).toEqual({ ok: true, calendario: [] })
    const r = calendarioValido([MESA_FEB, MESA_JUL, CUATRI_1])
    expect(r.ok).toBe(true)
  })

  it('rechaza una fecha que no existe (2027-02-30) y un formato que no es AAAA-MM-DD', () => {
    expect(calendarioValido([mesa('Mesa', '2027-02-30', '2027-03-12')])).toMatchObject({ ok: false, motivo: 'fecha', indice: 0 })
    expect(calendarioValido([mesa('Mesa', '2027-2-3', '2027-03-12')])).toMatchObject({ ok: false, motivo: 'fecha' })
    expect(calendarioValido([mesa('Mesa', 12 as never, '2027-03-12')])).toMatchObject({ ok: false })
  })

  it('rechaza desde mayor que hasta, y acepta desde igual a hasta', () => {
    expect(calendarioValido([mesa('Mesa', '2027-03-12', '2027-03-11')])).toMatchObject({ ok: false, motivo: 'orden', indice: 0 })
    expect(calendarioValido([mesa('Mesa', '2027-03-12', '2027-03-12')]).ok).toBe(true)
  })

  it('rechaza dos mesas que se pisan, pero acepta una mesa y un cuatrimestre que se pisan', () => {
    const r = calendarioValido([MESA_FEB, mesa('Otra', '2027-03-12', '2027-03-20')])
    expect(r).toMatchObject({ ok: false, motivo: 'pisa', indice: 1 })
    expect(calendarioValido([mesa('Mesa', '2027-03-01', '2027-03-20'), cuatri('Cuatri', '2027-03-10', '2027-07-01')]).ok).toBe(true)
  })

  it('rechaza el nombre de menos de 2 o de más de 60, y un tipo desconocido', () => {
    expect(calendarioValido([mesa('M', '2027-02-08', '2027-03-12')])).toMatchObject({ ok: false, motivo: 'nombre' })
    expect(calendarioValido([mesa('x'.repeat(61), '2027-02-08', '2027-03-12')])).toMatchObject({ ok: false, motivo: 'nombre' })
    expect(calendarioValido([mesa('x'.repeat(60), '2027-02-08', '2027-03-12')]).ok).toBe(true)
    expect(calendarioValido([{ tipo: 'feria', nombre: 'Feria', desde: '2027-02-08', hasta: '2027-03-12' } as never])).toMatchObject({ ok: false, motivo: 'forma' })
  })

  it('rechaza 13 turnos y acepta 12', () => {
    const turnos = (n: number) => Array.from({ length: n }, (_, i) => mesa(`Mesa ${i + 1}`, `2027-${String(i + 1).padStart(2, '0')}-01`, `2027-${String(i + 1).padStart(2, '0')}-10`))
    expect(calendarioValido(turnos(12)).ok).toBe(true)
    expect(calendarioValido([...turnos(12), mesa('Mesa 13', '2028-01-01', '2028-01-10')])).toMatchObject({ ok: false, motivo: 'tope' })
  })

  it('no es una lista: rechaza', () => {
    expect(calendarioValido(null)).toMatchObject({ ok: false, motivo: 'forma' })
    expect(calendarioValido({})).toMatchObject({ ok: false, motivo: 'forma' })
  })

  it('devuelve los turnos recortados y ordenados por fecha, sin campos de más', () => {
    const r = calendarioValido([{ ...MESA_JUL, nombre: '  Mesa de julio ', extra: 'x' }, MESA_FEB])
    expect(r).toEqual({ ok: true, calendario: [MESA_FEB, MESA_JUL] })
  })
})

describe('COM4b · turnoVigenteOProximo', () => {
  const cal = [MESA_FEB, MESA_JUL, CUATRI_1]
  it('el turno que contiene hoy', () => {
    expect(turnoVigenteOProximo(cal, 'mesa', '2027-03-01')).toEqual(MESA_FEB)
    expect(turnoVigenteOProximo(cal, 'mesa', '2027-02-08')).toEqual(MESA_FEB)
    expect(turnoVigenteOProximo(cal, 'mesa', '2027-03-12')).toEqual(MESA_FEB)
  })
  it('si ninguno lo contiene, el más cercano que viene', () => {
    expect(turnoVigenteOProximo(cal, 'mesa', '2027-03-13')).toEqual(MESA_JUL)
    expect(turnoVigenteOProximo(cal, 'mesa', '2027-01-01')).toEqual(MESA_FEB)
  })
  it('sin ninguno que venga, null; y sin calendario, null', () => {
    expect(turnoVigenteOProximo(cal, 'mesa', '2027-07-17')).toBeNull()
    expect(turnoVigenteOProximo([], 'mesa', '2027-03-01')).toBeNull()
  })
  it('mira solo el tipo pedido', () => {
    expect(turnoVigenteOProximo(cal, 'cuatrimestre', '2027-03-01')).toEqual(CUATRI_1)
    expect(turnoVigenteOProximo([MESA_FEB], 'cuatrimestre', '2027-03-01')).toBeNull()
  })
})

describe('COM4b · ultimoTurnoTerminado', () => {
  const cal = [MESA_FEB, MESA_JUL, CUATRI_1]
  it('el de ese tipo que terminó más tarde, antes de hoy', () => {
    expect(ultimoTurnoTerminado(cal, 'mesa', '2027-03-13')).toEqual(MESA_FEB)
    expect(ultimoTurnoTerminado(cal, 'mesa', '2027-08-01')).toEqual(MESA_JUL)
  })
  it('el día del hasta todavía no terminó', () => {
    expect(ultimoTurnoTerminado(cal, 'mesa', '2027-03-12')).toBeNull()
  })
  it('sin ninguno terminado, null', () => {
    expect(ultimoTurnoTerminado(cal, 'mesa', '2027-01-01')).toBeNull()
    expect(ultimoTurnoTerminado([], 'mesa', '2027-08-01')).toBeNull()
  })
})
