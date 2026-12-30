/** L59 · O2 (K8): quien era de un curso cerrado puede dejar de sumar en los totales conservados, y volver. Datos ficticios. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ sql: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { cambiarSumaEnTotales, sumaEnLosTotales } from './curso-cerrado-server'

const consulta = () => ({ texto: (m.sql.mock.calls[0][0] as string[]).join('?'), valores: m.sql.mock.calls[0].slice(1) as unknown[] })

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('MAESTRIA_COORDINACION_TOTALES_LINK', '1')
})
afterEach(() => vi.unstubAllEnvs())

describe('O2 · la casilla del curso cerrado', () => {
  it('dice si la materia suma; si nunca sumó, no hay casilla', async () => {
    m.sql.mockResolvedValueOnce([{ suma: true }]).mockResolvedValueOnce([])
    expect(await sumaEnLosTotales('u', 7)).toBe(true)
    expect(await sumaEnLosTotales('u', 7)).toBeNull()
  })

  it('solo mira a quien compartía al cierre, con el texto que avisa de los totales', async () => {
    m.sql.mockResolvedValue([])
    await sumaEnLosTotales('u', 7)
    const { texto, valores } = consulta()
    expect(texto).toContain('t.retirado_en >= c.cerrado_el')
    expect(texto).toContain('t.compartido_en <= c.cerrado_el')
    expect(texto).toContain('t.curso_id IS NULL')
    expect(valores).toContain('curso-2026-12-v2-totales')
  })

  it('desmarcar pone la hora de ahora y marcar vuelve a la del cierre: la que pide la consulta de los totales conservados', async () => {
    m.sql.mockResolvedValue([{ suma: false }])
    expect(await cambiarSumaEnTotales('u', 7, false)).toBe(false)
    const { texto, valores } = consulta()
    expect(texto).toContain('retirado_en = CASE WHEN ?::boolean THEN c.cerrado_el ELSE NOW() END')
    expect(valores[0]).toBe(false)
    expect(texto).toContain('t.retirado_en >= c.cerrado_el')
    // Los totales solo cuentan la materia de un curso cerrado si las dos horas son iguales.
    const totales = readFileSync(join(__dirname, 'instituciones-totales-link-server.ts'), 'utf8')
    expect(totales).toContain('t.retirado_en = c.cerrado_el')
  })

  it('con la variable apagada no lee ni escribe', async () => {
    vi.stubEnv('MAESTRIA_COORDINACION_TOTALES_LINK', '')
    expect(await sumaEnLosTotales('u', 7)).toBeNull()
    expect(await cambiarSumaEnTotales('u', 7, false)).toBeNull()
    expect(m.sql).not.toHaveBeenCalled()
  })

  it('sin la 092, no hay casilla', async () => {
    m.sql.mockRejectedValue(Object.assign(new Error('no existe'), { code: '42703' }))
    expect(await sumaEnLosTotales('u', 7)).toBeNull()
  })
})
