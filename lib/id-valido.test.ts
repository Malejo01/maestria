import { describe, expect, it } from 'vitest'
import { esIdDeLaBase, esIdDeTexto, ID_DE_TEXTO_MAXIMO, ID_MAXIMO_DE_LA_BASE, idDeTextoSchema, idPositivoDeRuta, idDeLaBaseDeRuta } from './id-valido'

describe('idPositivoDeRuta', () => {
  it('acepta enteros positivos', () => {
    expect(idPositivoDeRuta('7')).toBe(7)
    expect(idPositivoDeRuta('1204')).toBe(1204)
  })
  it('rechaza lo que no es un entero positivo', () => {
    for (const v of ['abc', '', '0', '-3', '1.5', '1e3', ' 4', '12abc', '9'.repeat(20)]) expect(idPositivoDeRuta(v)).toBeNull()
  })
})

describe('esIdDeLaBase (LS298)', () => {
  it('acepta de 1 hasta el máximo de un int4', () => {
    expect(esIdDeLaBase(1)).toBe(true)
    expect(esIdDeLaBase(ID_MAXIMO_DE_LA_BASE)).toBe(true)
  })
  it('rechaza lo que Postgres no puede tener como id', () => {
    for (const v of [0, -1, 1.5, ID_MAXIMO_DE_LA_BASE + 1, 99_999_999_999, Number.NaN, Infinity, '5', null, undefined, true]) expect(esIdDeLaBase(v)).toBe(false)
  })
  it('idPositivoDeRuta también corta lo que no entra en un int4', () => {
    expect(idPositivoDeRuta(String(ID_MAXIMO_DE_LA_BASE))).toBe(ID_MAXIMO_DE_LA_BASE)
    expect(idPositivoDeRuta(String(ID_MAXIMO_DE_LA_BASE + 1))).toBeNull()
  })
})

describe('esIdDeTexto (LS298b)', () => {
  it('acepta ids de usuario normales', () => {
    expect(esIdDeTexto('stg-demo-sofia')).toBe(true)
    expect(esIdDeTexto('b2f1c9d0-1111-4222-8333-123456789abc')).toBe(true)
    expect(esIdDeTexto('a'.repeat(ID_DE_TEXTO_MAXIMO))).toBe(true)
  })
  it('rechaza vacío, largo absurdo, NUL y otros caracteres de control', () => {
    for (const v of ['', 'a'.repeat(ID_DE_TEXTO_MAXIMO + 1), 'a\u0000b', 'a\nb', 'a\u007fb', 5, null, undefined, {}]) expect(esIdDeTexto(v)).toBe(false)
  })
  it('el esquema zod usa el mismo criterio', () => {
    expect(idDeTextoSchema.safeParse('u1').success).toBe(true)
    expect(idDeTextoSchema.safeParse('u\u00001').success).toBe(false)
  })
})

describe('LS354 · idDeTextoDeRuta', () => {
  it('decodifica un id escapado bien y rechaza la basura', async () => {
    const { idDeTextoDeRuta } = await import('./id-valido')
    expect(idDeTextoDeRuta('google%7C123')).toBe('google|123')
    expect(idDeTextoDeRuta('abc')).toBe('abc')
    expect(idDeTextoDeRuta('%E0%A4%A')).toBeNull()
    expect(idDeTextoDeRuta('%')).toBeNull()
    expect(idDeTextoDeRuta('a%00b')).toBeNull()
    expect(idDeTextoDeRuta('')).toBeNull()
    expect(idDeTextoDeRuta('x'.repeat(201))).toBeNull()
  })
})

describe('LS360 · ids de parámetros de búsqueda', () => {
  it('idPositivoDeConsulta: el primero si es array, y solo enteros de la base', async () => {
    const { idPositivoDeConsulta } = await import('./id-valido')
    expect(idPositivoDeConsulta('12')).toBe(12)
    expect(idPositivoDeConsulta(['7', 'x'])).toBe(7)
    for (const malo of ['abc', 'NaN', '-3', '0', '1.5', '1e3', '99999999999', '', undefined, null, 5, ['x']]) expect(idPositivoDeConsulta(malo), String(malo)).toBeNull()
  })

  it('consultaDeDestino: alumno, grupo o invitación; uno presente pero basura no cae al siguiente', async () => {
    const { consultaDeDestino } = await import('./id-valido')
    expect(consultaDeDestino({ alumno: 'google|1' })).toBe('alumno=google%7C1')
    expect(consultaDeDestino({ invitacion: '4' })).toBe('invitacion=4')
    expect(consultaDeDestino({ grupo: '3' })).toBeNull()
    expect(consultaDeDestino({ grupo: '3' }, { conGrupo: true })).toBe('grupo=3')
    expect(consultaDeDestino({ alumno: 'a\u0000b', invitacion: '4' })).toBeNull()
    expect(consultaDeDestino({ grupo: 'abc', invitacion: '4' }, { conGrupo: true })).toBeNull()
    expect(consultaDeDestino({})).toBeNull()
  })
})

describe('idDeLaBaseDeRuta (LS335)', () => {
  it('un entero positivo que entra en un int4', () => {
    expect(idDeLaBaseDeRuta('7')).toBe(7)
    expect(idDeLaBaseDeRuta('2147483647')).toBe(2147483647)
  })
  it('lo demás es null', () => {
    for (const v of ['0', '-3', '1.5', 'abc', '', '2147483648', 'NaN']) expect(idDeLaBaseDeRuta(v)).toBeNull()
  })
})
