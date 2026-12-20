import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { esSoloLectura } from '../../lib/topes-por-plan'
import { CONSULTA_DE_VERIFICADOR, tablaMarkdown } from './agregados-verificador'

describe('agregados-verificador (CB0)', () => {
  it('el archivo no contiene sentencias que escriban', () => {
    const fuente = readFileSync(join(__dirname, 'agregados-verificador.ts'), 'utf8')
    expect(fuente).not.toMatch(/\b(INSERT|UPDATE|DELETE|DROP|TRUNCATE|ALTER)\b/i)
  })
  it('la consulta es una sola sentencia de lectura, con parámetro para los días', () => {
    expect(esSoloLectura(CONSULTA_DE_VERIFICADOR)).toBe(true)
    expect(CONSULTA_DE_VERIFICADOR).toContain("endpoint = 'verificar_pregunta'")
    expect(CONSULTA_DE_VERIFICADOR).toContain('$1')
  })
  it('prueba en seco: la tabla con filas inventadas, con total y % de vencidas', () => {
    const t = tablaMarkdown([
      { dia: '2026-12-19', status: 'ok', llamadas: 90, sin_tokens_de_salida: 0, salida_promedio: 120, costo_usd: 0.5 },
      { dia: '2026-12-19', status: 'error', llamadas: 10, sin_tokens_de_salida: 8, salida_promedio: 600, costo_usd: 0.01 },
    ])
    expect(t).toContain('| 2026-12-19 | error | 10 | 8 | 80.0 % | 600 | 0.0100 |')
    expect(t).toContain('**100**')
    expect(t).toContain('**8.0 %**')
  })
  it('sin filas, la tabla no se rompe', () => {
    expect(tablaMarkdown([])).toContain('**0**')
  })
})
