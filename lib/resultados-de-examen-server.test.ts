import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock } = vi.hoisted(() => ({ sqlMock: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/valvula-de-migracion', async (orig) => ({ ...(await orig<object>()), avisarFalloDeValvula: vi.fn() }))

import { guardarResultadoDeExamen, leerRespuestasDeExamen, olvidarLa082, tieneLa082 } from './resultados-de-examen-server'

const textoDe = (llamada: unknown[]) => (llamada[0] as readonly string[]).join('?')

beforeEach(() => {
  sqlMock.mockReset()
  olvidarLa082()
})

describe('tieneLa082', () => {
  it('es true cuando la tabla existe, y recuerda el sí', async () => {
    sqlMock.mockResolvedValueOnce([{ tabla: 'resultados_de_examen' }])
    expect(await tieneLa082()).toBe(true)
    expect(await tieneLa082()).toBe(true)
    expect(sqlMock).toHaveBeenCalledTimes(1)
  })
  it('es false sin la tabla y ante un error (nunca lanza)', async () => {
    sqlMock.mockResolvedValueOnce([{ tabla: null }])
    expect(await tieneLa082()).toBe(false)
    olvidarLa082()
    sqlMock.mockRejectedValueOnce(new Error('red'))
    expect(await tieneLa082()).toBe(false)
  })
})

describe('guardarResultadoDeExamen', () => {
  it('una materia ajena es "ajena" y no escribe', async () => {
    sqlMock.mockResolvedValueOnce([])
    expect(await guardarResultadoDeExamen('u1', 7, 'aprobe', new Date('2026-12-22T15:00:00Z'))).toBe('ajena')
    expect(sqlMock).toHaveBeenCalledTimes(1)
  })
  it('sin la 082 no escribe', async () => {
    sqlMock.mockResolvedValueOnce([{ fecha_examen: '2026-12-21' }]).mockResolvedValueOnce([{ tabla: null }])
    expect(await guardarResultadoDeExamen('u1', 7, 'aprobe')).toBe('sin_migracion')
    expect(sqlMock).toHaveBeenCalledTimes(2)
  })
  it('con la 082 hace un solo upsert por (persona, materia, turno)', async () => {
    sqlMock.mockResolvedValueOnce([{ fecha_examen: '2026-12-21' }]).mockResolvedValueOnce([{ tabla: 'x' }]).mockResolvedValueOnce([])
    expect(await guardarResultadoDeExamen('u1', 7, 'no_aprobe')).toBe('ok')
    const t = textoDe(sqlMock.mock.calls[2])
    expect(t).toContain('INSERT INTO resultados_de_examen')
    expect(t).toContain('ON CONFLICT (user_id, materia_id, turno) DO UPDATE')
    expect(sqlMock.mock.calls[2].slice(1)).toEqual(['u1', 7, '2026-12-21', 'no_aprobe'])
  })
  it('una tabla que desaparece a mitad de camino es "sin_migracion", no un 500', async () => {
    sqlMock.mockResolvedValueOnce([{ fecha_examen: '2026-12-21' }]).mockResolvedValueOnce([{ tabla: 'x' }]).mockRejectedValueOnce({ code: '42P01' })
    expect(await guardarResultadoDeExamen('u1', 7, 'no_rendi')).toBe('sin_migracion')
  })
})

describe('leerRespuestasDeExamen', () => {
  it('sin la 082 o sin materias, un mapa vacío', async () => {
    expect((await leerRespuestasDeExamen([])).size).toBe(0)
    sqlMock.mockResolvedValueOnce([{ tabla: null }])
    expect((await leerRespuestasDeExamen([1])).size).toBe(0)
  })
  it('trae cada respuesta con su turno, en orden', async () => {
    sqlMock.mockResolvedValueOnce([{ tabla: 'x' }]).mockResolvedValueOnce([
      { materia_id: 1, turno: '2026-12-01', resultado: 'no_aprobe' },
      { materia_id: 1, turno: '2027-02-10', resultado: 'aprobe' },
      { materia_id: 2, turno: '2026-12-01', resultado: 'no_rendi' },
    ])
    const m = await leerRespuestasDeExamen([1, 2])
    expect(m.get(1)).toEqual([{ turno: '2026-12-01', resultado: 'no_aprobe' }, { turno: '2027-02-10', resultado: 'aprobe' }])
    expect(m.get(2)).toEqual([{ turno: '2026-12-01', resultado: 'no_rendi' }])
  })
})
