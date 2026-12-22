import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  sql: vi.fn(),
  instituto: vi.fn(),
  calendario: vi.fn(),
  tiene082: vi.fn(),
}))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/portal-institucion-server', () => ({ institutoDeLaMateria: m.instituto }))
vi.mock('@/lib/instituciones-calendario-server', () => ({ leerCalendario: m.calendario }))
vi.mock('@/lib/resultados-de-examen-server', () => ({ tieneLa082: m.tiene082 }))
vi.mock('@/lib/valvula-de-migracion', async (orig) => ({ ...(await orig<object>()), avisarFalloDeValvula: vi.fn() }))

import { guardarResultadoDelPortal, leerComoTeFuePendiente } from './como-te-fue-portal-server'

const MESA = { tipo: 'mesa', nombre: 'Mesa ficticia', desde: '2026-12-10', hasta: '2026-12-21' }
const AHORA = new Date('2026-12-22T15:00:00Z')
const textoDe = (llamada: unknown[]) => (llamada[0] as readonly string[]).join('?')

beforeEach(() => {
  vi.resetAllMocks()
  m.instituto.mockResolvedValue({ id: 3, slug: 'x', nombre: 'X' })
  m.calendario.mockResolvedValue({ conCalendario: true, calendario: [MESA] })
  m.tiene082.mockResolvedValue(true)
})

describe('leerComoTeFuePendiente (COM6b)', () => {
  it('con una mesa que terminó ayer y un uso anterior, devuelve el turno', async () => {
    m.sql.mockResolvedValueOnce([{ primero: '2026-12-15T12:00:00Z' }]).mockResolvedValueOnce([])
    expect(await leerComoTeFuePendiente('g1', 7, AHORA)).toEqual({ turno: 'Mesa ficticia' })
  })
  it('sin resultados no hay tarjeta', async () => {
    m.sql.mockResolvedValueOnce([{ primero: null }]).mockResolvedValueOnce([])
    expect(await leerComoTeFuePendiente('g1', 7, AHORA)).toBeNull()
  })
  it('con la mesa sin terminar no hay tarjeta ni se consulta nada', async () => {
    m.calendario.mockResolvedValue({ conCalendario: true, calendario: [{ ...MESA, hasta: '2026-12-22' }] })
    expect(await leerComoTeFuePendiente('g1', 7, AHORA)).toBeNull()
    expect(m.sql).not.toHaveBeenCalled()
  })
  it('contestado ese turno no vuelve', async () => {
    m.sql.mockResolvedValueOnce([{ primero: '2026-12-15T12:00:00Z' }]).mockResolvedValueOnce([{ turno: 'Mesa ficticia' }])
    expect(await leerComoTeFuePendiente('g1', 7, AHORA)).toBeNull()
  })
  it('sin la 081 (calendario vacío), sin la 082 o sin instituto: null, sin leer la base', async () => {
    m.calendario.mockResolvedValue({ conCalendario: false, calendario: [] })
    expect(await leerComoTeFuePendiente('g1', 7, AHORA)).toBeNull()
    m.calendario.mockResolvedValue({ conCalendario: true, calendario: [MESA] })
    m.tiene082.mockResolvedValue(false)
    expect(await leerComoTeFuePendiente('g1', 7, AHORA)).toBeNull()
    m.tiene082.mockResolvedValue(true)
    m.instituto.mockResolvedValue(null)
    expect(await leerComoTeFuePendiente('g1', 7, AHORA)).toBeNull()
    expect(m.sql).not.toHaveBeenCalled()
  })
  it('un fallo de la base no rompe la materia: null', async () => {
    m.sql.mockRejectedValue(new Error('red'))
    expect(await leerComoTeFuePendiente('g1', 7, AHORA)).toBeNull()
  })
})

describe('guardarResultadoDelPortal (COM6b)', () => {
  it('guarda con el turno del calendario (nunca uno que mande el navegador), sobre su propia materia', async () => {
    m.sql.mockResolvedValueOnce([{ primero: '2026-12-15T12:00:00Z' }]).mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: 7 }])
    expect(await guardarResultadoDelPortal('g1', 7, 'no_rendi', AHORA)).toBe('ok')
    const t = textoDe(m.sql.mock.calls[2])
    expect(t).toContain('INSERT INTO resultados_de_examen')
    expect(t).toContain('ON CONFLICT (user_id, materia_id, turno) DO UPDATE')
    expect(t).toContain('personal = TRUE')
    expect(m.sql.mock.calls[2].slice(1)).toEqual(['g1', 'Mesa ficticia', 'no_rendi', 7, 'g1'])
  })
  it('una materia que no es suya es "ajena" y no deja fila', async () => {
    m.sql.mockResolvedValueOnce([{ primero: '2026-12-15T12:00:00Z' }]).mockResolvedValueOnce([]).mockResolvedValueOnce([])
    expect(await guardarResultadoDelPortal('g1', 7, 'aprobe', AHORA)).toBe('ajena')
  })
  it('sin la 082 no escribe; sin mesa terminada, "sin_turno"', async () => {
    m.tiene082.mockResolvedValue(false)
    expect(await guardarResultadoDelPortal('g1', 7, 'aprobe', AHORA)).toBe('sin_migracion')
    m.tiene082.mockResolvedValue(true)
    m.calendario.mockResolvedValue({ conCalendario: true, calendario: [] })
    expect(await guardarResultadoDelPortal('g1', 7, 'aprobe', AHORA)).toBe('sin_turno')
    expect(m.sql).not.toHaveBeenCalled()
  })
  it('una tabla que desaparece a mitad de camino es "sin_migracion"', async () => {
    m.sql.mockResolvedValueOnce([{ primero: '2026-12-15T12:00:00Z' }]).mockResolvedValueOnce([]).mockRejectedValueOnce({ code: '42P01' })
    expect(await guardarResultadoDelPortal('g1', 7, 'aprobe', AHORA)).toBe('sin_migracion')
  })
  it('exige lo mismo que la tarjeta: sin uso hasta la mesa, o con el turno ya contestado, no escribe', async () => {
    m.sql.mockResolvedValueOnce([{ primero: null }]).mockResolvedValueOnce([])
    expect(await guardarResultadoDelPortal('g1', 7, 'aprobe', AHORA)).toBe('sin_turno')
    m.sql.mockResolvedValueOnce([{ primero: '2026-12-22T12:00:00Z' }]).mockResolvedValueOnce([])
    expect(await guardarResultadoDelPortal('g1', 7, 'aprobe', AHORA)).toBe('sin_turno')
    m.sql.mockResolvedValueOnce([{ primero: '2026-12-15T12:00:00Z' }]).mockResolvedValueOnce([{ turno: 'Mesa ficticia' }])
    expect(await guardarResultadoDelPortal('g1', 7, 'aprobe', AHORA)).toBe('sin_turno')
    expect(m.sql).toHaveBeenCalledTimes(6)
    expect(m.sql.mock.calls.some((c) => textoDe(c).includes('INSERT'))).toBe(false)
  })
})
