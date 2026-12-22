import { beforeEach, describe, expect, it, vi } from 'vitest'

const sqlMock = vi.fn()
vi.mock('@/lib/db', () => ({ sql: (...args: unknown[]) => sqlMock(...args) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { guardarCalendario, leerCalendario, leerCalendarioDeLaMateria, olvidarLa081, tieneLa081 } from '@/lib/instituciones-calendario-server'

const CAL = [{ tipo: 'mesa', nombre: 'Mesa de febrero', desde: '2027-02-08', hasta: '2027-03-12' }]
const faltaTabla = Object.assign(new Error('no existe'), { code: '42P01' })
const faltaColumna = Object.assign(new Error('no existe'), { code: '42703' })
const conLa081 = () => sqlMock.mockResolvedValueOnce([{ columna: 1, pases: 'pases_del_instituto' }])
const sinLa081 = () => sqlMock.mockResolvedValueOnce([{ columna: null, pases: null }])

beforeEach(() => {
  sqlMock.mockReset()
  olvidarLa081()
})

describe('COM4b · tieneLa081: la válvula', () => {
  it('sí cuando están la columna y la tabla; recuerda el sí', async () => {
    conLa081()
    expect(await tieneLa081()).toBe(true)
    expect(await tieneLa081()).toBe(true)
    expect(sqlMock).toHaveBeenCalledTimes(1)
  })
  it('no cuando falta alguna, y recuerda el no unos minutos', async () => {
    sqlMock.mockResolvedValueOnce([{ columna: 1, pases: null }])
    expect(await tieneLa081(1000)).toBe(false)
    expect(await tieneLa081(2000)).toBe(false)
    expect(sqlMock).toHaveBeenCalledTimes(1)
  })
  it('si la base falla, es no (y no lanza)', async () => {
    sqlMock.mockRejectedValueOnce(new Error('red'))
    expect(await tieneLa081()).toBe(false)
  })
})

describe('COM4b · leerCalendario', () => {
  it('sin la 081 devuelve [] sin leer la columna', async () => {
    sinLa081()
    expect(await leerCalendario(3)).toEqual({ conCalendario: false, calendario: [] })
    expect(sqlMock).toHaveBeenCalledTimes(1)
  })
  it('con la 081 devuelve el calendario de la base', async () => {
    conLa081()
    sqlMock.mockResolvedValueOnce([{ calendario: CAL }])
    expect(await leerCalendario(3)).toEqual({ conCalendario: true, calendario: CAL })
  })
  it('un calendario roto en la base se lee como vacío', async () => {
    conLa081()
    sqlMock.mockResolvedValueOnce([{ calendario: [{ tipo: 'mesa' }] }])
    expect(await leerCalendario(3)).toEqual({ conCalendario: true, calendario: [] })
  })
  it('si la columna desaparece en el medio (42703), es como sin la 081', async () => {
    conLa081()
    sqlMock.mockRejectedValueOnce(faltaColumna)
    expect(await leerCalendario(3)).toEqual({ conCalendario: false, calendario: [] })
  })
  it('un id que no sirve no consulta nada', async () => {
    expect(await leerCalendario(0)).toEqual({ conCalendario: false, calendario: [] })
    expect(sqlMock).not.toHaveBeenCalled()
  })
})

describe('COM4b · guardarCalendario', () => {
  it('sin la 081 no escribe', async () => {
    sinLa081()
    expect(await guardarCalendario(3, CAL as never)).toEqual({ ok: false, motivo: 'sin_migracion' })
    expect(sqlMock).toHaveBeenCalledTimes(1)
  })
  it('con la 081 escribe el jsonb y devuelve ok', async () => {
    conLa081()
    sqlMock.mockResolvedValueOnce([{ id: 3 }])
    expect(await guardarCalendario(3, CAL as never)).toEqual({ ok: true })
    expect(JSON.parse(String(sqlMock.mock.calls[1][1]))).toEqual(CAL)
  })
  it('un instituto que no existe: no_existe', async () => {
    conLa081()
    sqlMock.mockResolvedValueOnce([])
    expect(await guardarCalendario(99, CAL as never)).toEqual({ ok: false, motivo: 'no_existe' })
  })
  it('si falta la tabla en el medio (42P01): sin_migracion', async () => {
    conLa081()
    sqlMock.mockRejectedValueOnce(faltaTabla)
    expect(await guardarCalendario(3, CAL as never)).toEqual({ ok: false, motivo: 'sin_migracion' })
  })
})

describe('COM4c · leerCalendarioDeLaMateria', () => {
  it('el instituto de la materia y su calendario', async () => {
    sqlMock.mockResolvedValueOnce([{ id: 3 }])
    conLa081()
    sqlMock.mockResolvedValueOnce([{ calendario: CAL }])
    expect(await leerCalendarioDeLaMateria(57)).toEqual({ institucionId: 3, conCalendario: true, calendario: CAL })
  })
  it('una materia que no es de un instituto: null, sin leer el calendario', async () => {
    sqlMock.mockResolvedValueOnce([])
    expect(await leerCalendarioDeLaMateria(57)).toBeNull()
    expect(sqlMock).toHaveBeenCalledTimes(1)
  })
  it('sin la 081 el calendario es [] pero el instituto se sabe', async () => {
    sqlMock.mockResolvedValueOnce([{ id: 3 }])
    sinLa081()
    expect(await leerCalendarioDeLaMateria(57)).toEqual({ institucionId: 3, conCalendario: false, calendario: [] })
  })
  it('sin la 074 (42P01): null y no lanza; un id que no sirve no consulta', async () => {
    sqlMock.mockRejectedValueOnce(faltaTabla)
    expect(await leerCalendarioDeLaMateria(57)).toBeNull()
    sqlMock.mockReset()
    expect(await leerCalendarioDeLaMateria(0)).toBeNull()
    expect(sqlMock).not.toHaveBeenCalled()
  })
})
