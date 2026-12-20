import { describe, expect, it } from 'vitest'
import { CASOS_CB5, informe, medir } from './medir-pistas-cb5'

describe('medir-pistas-cb5 · modo simulado', () => {
  it('son 20 abiertas ficticias: las 8 de BJ2 y 12 nuevas, sin ids repetidos', () => {
    expect(CASOS_CB5).toHaveLength(20)
    expect(CASOS_CB5.every((c) => c.q.type === 'numeric' || c.q.type === 'short_answer')).toBe(true)
    expect(new Set(CASOS_CB5.map((c) => c.q.id)).size).toBe(20)
    expect(new Set(CASOS_CB5.map((c) => c.materia)).size).toBeGreaterThan(5)
  })

  it('corre sin red ni claves, juzga la cruda y la final y arma el informe', async () => {
    const a = await medir({ real: false, maxUsd: 0.5, etiqueta: 'antes' })
    const d = await medir({ real: false, maxUsd: 0.5, etiqueta: 'despues' })
    expect(a.corte).toBeNull()
    expect(a.n).toBe(20)
    expect(a.final.evaluadas).toBe(20)
    expect(a.filas.some((f) => f.cruda)).toBe(true)
    const r = informe(a, d)
    expect(r.md).toContain('SIMULADO')
    expect(r.md).toContain('Pista final: específicas')
    expect(r.md).toContain('Veredicto')
  }, 60_000)
})
