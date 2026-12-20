import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, capturar } = vi.hoisted(() => ({ sqlMock: vi.fn(), capturar: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: capturar }))

import { olvidarLa077, tieneLa077 } from '@/lib/valvulas-institucion'
import { olvidarAvisosDeValvulas } from '@/lib/valvula-de-migracion'

beforeEach(() => {
  sqlMock.mockReset()
  capturar.mockReset()
  olvidarLa077()
  olvidarAvisosDeValvulas()
})

describe('CI3 · tieneLa077 (la válvula: sin la columna, no hay sugerencia)', () => {
  it('pregunta por la columna sugerencia de cursos_institucion', async () => {
    sqlMock.mockResolvedValueOnce([{ hay: 1 }])
    expect(await tieneLa077()).toBe(true)
    const texto = (sqlMock.mock.calls[0][0] as TemplateStringsArray).join('?')
    expect(texto).toContain("table_name = 'cursos_institucion'")
    expect(texto).toContain("column_name = 'sugerencia'")
  })
  it('sin la columna: no, y recuerda el no unos 5 minutos', async () => {
    sqlMock.mockResolvedValue([])
    const t0 = 1_000_000
    expect(await tieneLa077(t0)).toBe(false)
    expect(await tieneLa077(t0 + 60_000)).toBe(false)
    expect(sqlMock).toHaveBeenCalledTimes(1)
    expect(await tieneLa077(t0 + 6 * 60_000)).toBe(false)
    expect(sqlMock).toHaveBeenCalledTimes(2)
  })
  it('recuerda el sí para siempre', async () => {
    sqlMock.mockResolvedValueOnce([{ hay: 1 }])
    await tieneLa077()
    await tieneLa077()
    expect(sqlMock).toHaveBeenCalledTimes(1)
  })
  it('si la base falla, es «no» (no escribe ni muestra nada), no lo recuerda más de 10 s y avisa', async () => {
    sqlMock.mockRejectedValueOnce(Object.assign(new Error('red'), { code: '08006' }))
    const t0 = 2_000_000
    expect(await tieneLa077(t0)).toBe(false)
    expect(capturar).toHaveBeenCalledTimes(1)
    sqlMock.mockResolvedValueOnce([{ hay: 1 }])
    expect(await tieneLa077(t0 + 11_000)).toBe(true)
  })
})
