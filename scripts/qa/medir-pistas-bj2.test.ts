import { describe, expect, it } from 'vitest'
import { CASOS, medir } from './medir-pistas-bj2'

describe('medir-pistas-bj2 · modo simulado', () => {
  it('son 40 casos ficticios, 10 por materia, con los cuatro tipos y sin ids repetidos', () => {
    expect(CASOS).toHaveLength(40)
    for (const m of ['Matemática', 'Historia', 'Biología', 'Lengua']) expect(CASOS.filter((c) => c.materia === m)).toHaveLength(10)
    const tipos = new Set(CASOS.map((c) => c.q.type))
    expect(tipos).toContain('true_false')
    expect(tipos).toContain('multiple_choice')
    expect(tipos).toContain('numeric')
    expect(new Set(CASOS.map((c) => c.q.id)).size).toBe(40)
  })

  it('corre sin red ni claves, mide las dos pistas y no gasta', async () => {
    const r = await medir({ real: false, maxUsd: 2 })
    expect(r.corte).toBeNull()
    expect(r.nueva.n).toBe(40)
    expect(r.actual.n).toBe(40)
    expect(r.nueva.evaluadas).toBe(40)
    // BO1: desde el paso final las cerradas van a la general en las dos: la nueva no tiene menos específicas que la actual.
    expect(r.actual.especificas).toBeLessThanOrEqual(r.nueva.especificas)
    expect(r.actual.pistaUsd).toBeLessThanOrEqual(r.nueva.pistaUsd)
    // BO1d: el simulado vuelve a pasar por el chequeo: las abiertas llegan a la IA simulada y alguna se entrega o se rechaza.
    const json = r.json as { filas: { tipo: string; general: boolean }[]; porRegalo: number }
    const abiertas = json.filas.filter((f) => ['numeric', 'short_answer'].includes(f.tipo))
    expect(abiertas.length).toBeGreaterThan(0)
    expect(abiertas.some((f) => !f.general) || json.porRegalo > 0).toBe(true)
    expect(r.md).toContain('SIMULADO')
    expect(r.md).toContain('Específicas de su pregunta')
    expect(r.md).toContain('p90')
  }, 60_000)
})
