import { afterEach, describe, expect, it } from 'vitest'
import { parseOptionalDate, parseOptionalPositiveInt } from './classrooms-server'

/**
 * LS272 · Validación de lo que el docente manda al crear o mover una tarea. Mismo defecto que el de LS270 en el examen: una fecha
 * «válida para JavaScript» pero que no es la que escribió (2026-02-31 → 3 de marzo; «5» → mayo de 2001) o que da un pase de décadas.
 */
describe('parseOptionalDate', () => {
  it('lo ausente es undefined y lo vaciado (null o «») es null', () => {
    expect(parseOptionalDate(undefined)).toBeUndefined()
    expect(parseOptionalDate(null)).toBeNull()
    expect(parseOptionalDate('')).toBeNull()
  })

  it('acepta las ISO que manda el navegador (toISOString) y las de solo fecha', () => {
    expect(parseOptionalDate('2026-12-15T10:00:00.000Z')?.toISOString()).toBe('2026-12-15T10:00:00.000Z')
    expect(parseOptionalDate('2026-12-15T23:59:00-03:00')?.toISOString()).toBe('2026-12-16T02:59:00.000Z')
    expect(parseOptionalDate('2026-12-15')?.toISOString()).toBe('2026-12-15T00:00:00.000Z')
    expect(parseOptionalDate('2028-02-29')?.toISOString()).toBe('2028-02-29T00:00:00.000Z') // bisiesto
  })

  it('rechaza un día que no existe en vez de correrlo al mes siguiente', () => {
    for (const v of ['2026-02-31', '2026-02-29', '2026-04-31', '2026-12-15T10:00:00Z'.replace('12-15', '02-30'), '2026-13-01']) {
      expect(parseOptionalDate(v), v).toBeUndefined()
    }
  })

  it('rechaza lo que no es una fecha escrita en ISO: números, booleanos, listas, objetos y textos sueltos', () => {
    for (const v of [0, 5, 1.5, true, false, [], ['2026-12-15'], {}, '5', '1', 'true', 'Feb 31 2026', 'mañana', '15/12/2026', ' 2026-12-15 ']) {
      expect(parseOptionalDate(v), JSON.stringify(v)).toBeUndefined()
    }
  })

  it('rechaza años absurdos (antes de 2000 o después de 2100)', () => {
    for (const v of ['0001-01-01', '1999-12-31', '2101-01-01', '99999-01-01', '+275760-09-13T00:00:00.000Z']) {
      expect(parseOptionalDate(v), v).toBeUndefined()
    }
  })
})

describe('parseOptionalPositiveInt', () => {
  it('lo ausente es undefined y lo vaciado es null', () => {
    expect(parseOptionalPositiveInt(undefined)).toBeUndefined()
    expect(parseOptionalPositiveInt(null)).toBeNull()
    expect(parseOptionalPositiveInt('')).toBeNull()
  })

  it('acepta enteros positivos, como número o como texto de dígitos', () => {
    expect(parseOptionalPositiveInt(3)).toBe(3)
    expect(parseOptionalPositiveInt('3')).toBe(3)
    expect(parseOptionalPositiveInt(1000)).toBe(1000)
  })

  it('rechaza cero, negativos, decimales, notación científica, booleanos, listas y lo que desborda el entero de la base', () => {
    for (const v of [0, -1, 1.5, '1.5', '1e3', '0x10', ' 5 ', true, [3], {}, 1001, 2 ** 31, 1e15, Infinity, NaN]) {
      expect(parseOptionalPositiveInt(v), JSON.stringify(v)).toBeUndefined()
    }
  })
})

describe('LS476 · una fecha con hora y sin zona es hora de Argentina, no la del servidor', () => {
  it('«2026-12-15T23:30:00» es 23:30 de Argentina (02:30Z del día siguiente), con o sin segundos y fracción', () => {
    expect(parseOptionalDate('2026-12-15T23:30:00')?.toISOString()).toBe('2026-12-16T02:30:00.000Z')
    expect(parseOptionalDate('2026-12-15T23:30')?.toISOString()).toBe('2026-12-16T02:30:00.000Z')
    expect(parseOptionalDate('2026-12-15T23:30:00.500')?.toISOString()).toBe('2026-12-16T02:30:00.500Z')
  })
  it('lo que ya trae zona no cambia', () => {
    expect(parseOptionalDate('2026-12-15T23:30:00Z')?.toISOString()).toBe('2026-12-15T23:30:00.000Z')
    expect(parseOptionalDate('2026-12-15T23:30:00+01:00')?.toISOString()).toBe('2026-12-15T22:30:00.000Z')
  })
})

describe('LS482 · la hora sin zona no depende de la zona del proceso', () => {
  const original = process.env.TZ
  afterEach(() => {
    if (original === undefined) delete process.env.TZ
    else process.env.TZ = original
  })

  // Sin el arreglo de LS476, `new Date('2026-12-15T23:30:00')` da un instante distinto en cada zona; con él, siempre es hora de Argentina.
  it.each(['UTC', 'America/Argentina/Buenos_Aires', 'Asia/Tokyo', 'America/Los_Angeles'])('en %s da el mismo instante absoluto', (zona) => {
    process.env.TZ = zona
    expect(parseOptionalDate('2026-12-15T23:30:00')?.getTime()).toBe(Date.UTC(2026, 11, 16, 2, 30, 0))
    expect(parseOptionalDate('2026-12-15T23:30')?.getTime()).toBe(Date.UTC(2026, 11, 16, 2, 30, 0))
    // Lo que ya trae zona no cambia, en ninguna.
    expect(parseOptionalDate('2026-12-15T23:30:00Z')?.getTime()).toBe(Date.UTC(2026, 11, 15, 23, 30, 0))
    expect(parseOptionalDate('2026-12-15T23:30:00-03:00')?.getTime()).toBe(Date.UTC(2026, 11, 16, 2, 30, 0))
    expect(parseOptionalDate('2026-12-15T23:30:00.250+01:00')?.getTime()).toBe(Date.UTC(2026, 11, 15, 22, 30, 0, 250))
  })

  it('una fracción de 6 (o más) dígitos con el -03:00 agregado la parsea V8: se queda en milisegundos', () => {
    expect(parseOptionalDate('2026-12-15T23:30:00.123456')?.toISOString()).toBe('2026-12-16T02:30:00.123Z')
    expect(parseOptionalDate('2026-12-15T23:30:00.123456789')?.toISOString()).toBe('2026-12-16T02:30:00.123Z')
    expect(parseOptionalDate('2026-12-15T23:30:00.123456Z')?.toISOString()).toBe('2026-12-15T23:30:00.123Z')
  })
})
