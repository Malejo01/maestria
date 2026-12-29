import { describe, expect, it } from 'vitest'
import { formatearPesosConCentavos } from './numeros'
import {
  canalDeCohorte, cohortesPorSemanaYCanal, conversionesDe, dividir, formatearConversion,
  normalizarCampanaDelGasto, parsearMonto, semanaDeRegistro, semanaDelGasto, type DocenteConHitos,
} from './embudo-hitos'

const d = (id: string, registro: string, canal: string | null, hitos: DocenteConHitos['hitos'] = {}, campana: string | null = null): DocenteConHitos => ({ id, registro, canal, campana, hitos })
const T = '2026-12-01T15:00:00Z'

describe('semanas', () => {
  it('el lunes en Argentina: el domingo a la noche (UTC lunes) sigue en la semana anterior', () => {
    expect(semanaDeRegistro('2026-12-07T12:00:00Z')).toBe('2026-12-07') // lunes mediodía
    expect(semanaDeRegistro('2026-12-07T01:00:00Z')).toBe('2026-11-30') // domingo 22 h en Argentina
    expect(semanaDeRegistro(new Date('2026-12-13T20:00:00Z'))).toBe('2026-12-07')
  })
  it('cualquier fecha del gasto se lleva al lunes', () => {
    expect(semanaDelGasto('2026-12-09')).toBe('2026-12-07')
    expect(semanaDelGasto('2026-12-07')).toBe('2026-12-07')
    expect(semanaDelGasto('mañana')).toBeNull()
  })
})

describe('conversiones y división por cero', () => {
  it('dividir', () => {
    expect(dividir(100, 4)).toBe(25)
    expect(dividir(100, 0)).toBeNull()
    expect(dividir(null, 3)).toBeNull()
    expect(dividir(Number.NaN, 3)).toBeNull()
  })
  it('L42 (C547) · cada hito sobre «Registro»; sin registros, null', () => {
    const c = conversionesDe({ registro: 4, primera_materia: 2, primer_alumno: 0, primera_tarea: 0, primera_entrega: 0, activado: 0, primer_pago: 0 })
    expect(c[0]).toEqual({ de: 'registro', a: 'primera_materia', valor: 0.5 })
    expect(c[1].valor).toBe(0)
    expect(c[2]).toEqual({ de: 'registro', a: 'primera_tarea', valor: 0 })
    expect(c).toHaveLength(6)
    expect(conversionesDe({ registro: 0, primera_materia: 0, primer_alumno: 0, primera_tarea: 0, primera_entrega: 0, activado: 0, primer_pago: 0 })[0].valor).toBeNull()
  })
  it('formatos', () => {
    expect(formatearConversion(0.456)).toBe('46 %')
    expect(formatearConversion(null)).toBe('—')
    expect(formatearPesosConCentavos(null)).toBe('—')
    expect(formatearPesosConCentavos(0)).toBe('$ 0')
  })
})

describe('cohortes', () => {
  const docentes = [
    d('a', T, 'meta', { primera_materia: T, primer_alumno: T, activado: T }, 'AD-X'),
    d('b', T, 'meta', { primera_materia: T }, 'AD-X'),
    d('c', T, 'meta', {}, 'AD-Y'),
    d('e', T, 'ig', { primera_materia: T, primer_pago: T }),
    d('f', '2026-12-08T15:00:00Z', null),
  ]
  const filas = cohortesPorSemanaYCanal(docentes)

  it('una fila por semana y canal, y una por campaña', () => {
    expect(filas.map((f) => `${f.semana} ${f.canal} ${f.campana ?? '-'}`)).toEqual([
      '2026-12-07 sin-dato -',
      '2026-11-30 ig -',
      '2026-11-30 meta -',
      '2026-11-30 meta AD-X',
      '2026-11-30 meta AD-Y',
    ])
  })
  it('cuenta quién llegó a cada hito', () => {
    const meta = filas.find((f) => f.canal === 'meta' && f.campana === null)!
    expect(meta.conteos).toMatchObject({ registro: 3, primera_materia: 2, primer_alumno: 1, activado: 1, primer_pago: 0 })
    expect(meta.conversiones[0].valor).toBeCloseTo(2 / 3)
    expect(meta.conversiones[1].valor).toBeCloseTo(1 / 3)
    const x = filas.find((f) => f.campana === 'AD-X')!
    expect(x.conteos.registro).toBe(2)
  })
  it('sin gasto no hay costos', () => {
    expect(filas.every((f) => f.gasto === null && f.costoPorRegistro === null)).toBe(true)
  })
})

describe('costos', () => {
  const docentes = [
    d('a', T, 'meta', { activado: T, primer_pago: T }, 'AD-X'),
    d('b', T, 'meta', {}, 'AD-X'),
    d('c', T, 'meta', {}, 'AD-Y'),
    d('e', T, 'meta', {}),
  ]
  it('el total del canal suma todo el gasto; la campaña, el suyo', () => {
    const filas = cohortesPorSemanaYCanal(docentes, [
      { semana: '2026-11-30', canal: 'meta', campana: 'AD-X', montoArs: 3000 },
      { semana: '2026-11-30', canal: 'meta', campana: '', montoArs: 1000 },
    ])
    const total = filas.find((f) => f.canal === 'meta' && f.campana === null)!
    expect(total.gasto).toBe(4000)
    expect(total.costoPorRegistro).toBe(1000)
    expect(total.costoPorActivado).toBe(4000)
    expect(total.costoPorPago).toBe(4000)
    const x = filas.find((f) => f.campana === 'AD-X')!
    expect(x.gasto).toBe(3000)
    expect(x.costoPorRegistro).toBe(1500)
    const y = filas.find((f) => f.campana === 'AD-Y')!
    expect(y.gasto).toBeNull()
    expect(y.costoPorRegistro).toBeNull()
  })
  it('con gasto y sin activados ni pagos: «—» (null), no infinito', () => {
    const filas = cohortesPorSemanaYCanal([d('c', T, 'meta', {})], [{ semana: '2026-11-30', canal: 'meta', campana: '', montoArs: 500 }])
    expect(filas[0].costoPorRegistro).toBe(500)
    expect(filas[0].costoPorActivado).toBeNull()
    expect(filas[0].costoPorPago).toBeNull()
  })
  it('gasto en una semana sin registros: aparece, sin costo por registro', () => {
    const filas = cohortesPorSemanaYCanal([], [{ semana: '2026-11-23', canal: 'meta', campana: '', montoArs: 800 }])
    expect(filas).toHaveLength(1)
    expect(filas[0]).toMatchObject({ gasto: 800, costoPorRegistro: null })
  })
  it('un gasto de un canal desconocido va a «sin dato»', () => {
    expect(canalDeCohorte('xyz')).toBe('sin-dato')
  })
})

describe('campaña del gasto', () => {
  it('normaliza', () => {
    expect(normalizarCampanaDelGasto(' ad-prueba ')).toBe('AD-PRUEBA')
    expect(normalizarCampanaDelGasto('')).toBe('')
    expect(normalizarCampanaDelGasto(undefined)).toBe('')
    expect(normalizarCampanaDelGasto('<script>')).toBeNull()
    expect(normalizarCampanaDelGasto(5)).toBeNull()
  })
})

describe('regla del total y campañas sin registros', () => {
  it('el total del canal = sin campaña + campañas, una sola vez', () => {
    const filas = cohortesPorSemanaYCanal([d('a', T, 'meta', {}, 'AD-X')], [
      { semana: '2026-11-30', canal: 'meta', campana: '', montoArs: 100 },
      { semana: '2026-11-30', canal: 'meta', campana: 'AD-X', montoArs: 200 },
    ])
    expect(filas.find((f) => f.campana === null)!.gasto).toBe(300)
    expect(filas.find((f) => f.campana === 'AD-X')!.gasto).toBe(200)
  })
  it('una campaña con gasto y sin registros esa semana tiene su fila', () => {
    const filas = cohortesPorSemanaYCanal([], [{ semana: '2026-11-30', canal: 'meta', campana: 'AD-Z', montoArs: 90 }])
    expect(filas.map((f) => f.campana)).toEqual([null, 'AD-Z'])
    expect(filas[1]).toMatchObject({ gasto: 90, costoPorRegistro: null })
  })
})

describe('parsearMonto', () => {
  it('formatos argentinos y simples', () => {
    expect(parsearMonto('1500')).toBe(1500)
    expect(parsearMonto('1.500')).toBe(1500)
    expect(parsearMonto('1.500,50')).toBe(1500.5)
    expect(parsearMonto('$ 1.234.567,8')).toBe(1234567.8)
    expect(parsearMonto('15,5')).toBe(15.5)
    expect(parsearMonto('15.5')).toBe(15.5)
    expect(parsearMonto('0')).toBe(0)
  })
  it('lo que no es un monto', () => {
    for (const malo of ['', 'mucho', '-5', '1,2,3', '1e5']) expect(parsearMonto(malo)).toBeNull()
  })
})
