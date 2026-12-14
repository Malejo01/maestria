import { describe, expect, it } from 'vitest'
import { armarPasos, informeFinal, juzgarMetas, leerClaves, leerContexto, leerGasto, leerPistas, leerRubrica, sumaDeTopes, sumaDeUltimosCostos } from './medir-final-bn2'

const CLAVES = `| Variante | Pedidos | Llegaron | Claves mal | Con algún defecto | Rehechas | Descartadas | Sin verificar | Primera (p50 / p90) | Total (p50 / p90) | Costo por cuestionario de 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| Sonnet | 5 | 49 | 0 (0,0 %) | 2 (4,1 %) | 9 | 4 | 0 | 8,0 s / 8,3 s | 25,3 s / 35,7 s | US$0,0794 |`
const CONTEXTO = `- Preguntas medidas: 40. Usan la orientación (juez): 8. Palabras clave: 9.
- Costo estimado por tokens (generación, verificador y juez): US$0.2980. No se leyó de x.`
const PISTAS = `Gasto estimado: US$0.4513 (techo US$2.00).
| Medida | Nueva | Actual | Meta |
|---|---|---|---|
| Regalan (juez, si + rodeo) | 2 de 40 (5.0 %) | 2 de 40 (5.0 %) | 0 |
| Específicas de su pregunta (juez) | 19 de 40 (47.5 %) | 14 de 40 (35.0 %) | ≥ 90 % |
| p90 de tiempo | 8.71 s | 7.72 s | ≤ 8 s |`
const BK2 = `| Corrección = nivel de Opus | 90,0 % (27 de 30) | ≥ 80 % (se cumple) |
| Gasto total de la corrida | US$0,1700 (techo US$1,0000) | — |`
const BI3 = `| Corrección = nivel de Opus | 90,0 % (18 de 20) |
| Gasto total de la corrida | US$0,0944 |`

describe('BN2 · los pasos', () => {
  it('los topes suman menos que el tope de BN (USD 3) y cubren las cinco metas', () => {
    const pasos = armarPasos(true)
    expect(sumaDeTopes(pasos)).toBeLessThanOrEqual(3)
    expect(sumaDeUltimosCostos(pasos)).toBeLessThan(sumaDeTopes(pasos))
    expect(pasos.map((p) => p.id)).toEqual(['claves', 'contexto', 'pistas', 'bi3', 'bk2'])
  })
  it('real: todos con --real y tope; claves y contexto con --env=staging', () => {
    for (const p of armarPasos(true)) {
      expect(p.args).toContain('--real')
      expect(p.args.some((a) => a.startsWith('--max-usd='))).toBe(true)
    }
    expect(armarPasos(true).find((p) => p.id === 'claves')!.args).toEqual(expect.arrayContaining(['--set-de=bn2', '--variantes=sonnet', '--sin-base', '--env=staging']))
  })
  it('en seco: ningún paso lleva --real ni --env, y los informes son .simulado', () => {
    for (const p of armarPasos(false)) {
      expect(p.args).not.toContain('--real')
      expect(p.args.some((a) => a.startsWith('--env='))).toBe(false)
    }
    for (const p of armarPasos(false).filter((x) => x.id !== 'contexto')) expect(p.salida).toMatch(/\.simulado\.md$/)
  })
})

describe('BN2 · lectura de los informes', () => {
  it('claves', () => {
    expect(leerClaves(CLAVES)).toEqual({ llegaron: 49, malPct: 0, defectoPct: 4.1, sinVerificar: 0, primera: '8,0 s / 8,3 s', total: '25,3 s / 35,7 s' })
    expect(leerClaves('nada')).toBeNull()
  })
  it('contexto, pistas, rúbrica y gasto', () => {
    expect(leerContexto(CONTEXTO)).toEqual({ usan: 8, medidas: 40, pct: 20 })
    expect(leerPistas(PISTAS)).toEqual({ regalan: 2, de: 40, especificasPct: 47.5, p90: '8.71 s' })
    expect(leerRubrica(BK2)).toEqual({ coinciden: 27, de: 30 })
    expect(leerGasto(CONTEXTO)).toBe(0.298)
    expect(leerGasto(PISTAS)).toBe(0.4513)
    expect(leerGasto(BK2)).toBe(0.17)
    expect(leerPistas('Sin juez')).toBeNull()
  })
})

describe('BN2 · veredicto', () => {
  const todo = { claves: leerClaves(CLAVES), contexto: leerContexto(CONTEXTO), pistas: leerPistas(PISTAS), rubricas: [leerRubrica(BI3), leerRubrica(BK2)] }
  it('cada meta con su umbral; la rúbrica pondera BI3 y BK2 juntos', () => {
    const m = juzgarMetas(todo)
    expect(m.map((x) => x.cumple)).toEqual([true, true, false, true, null])
    expect(m[3].valor).toBe('90,0 % (45 de 50)')
  })
  it('claves en 2 % justo no cumple (la meta es menor que 2); orientación en 33 % cumple', () => {
    expect(juzgarMetas({ ...todo, claves: { ...todo.claves!, malPct: 2 } })[0].cumple).toBe(false)
    expect(juzgarMetas({ ...todo, contexto: { usan: 33, medidas: 100, pct: 33 } })[1].cumple).toBe(true)
  })
  it('lo que no se pudo medir queda «sin medir», sin veredicto', () => {
    const m = juzgarMetas({ claves: null, contexto: null, pistas: null, rubricas: [null, null] })
    expect(m.every((x) => x.cumple === null && x.valor === 'sin medir')).toBe(true)
  })
  it('el informe dice si es simulado y lista los pasos', () => {
    const md = informeFinal({ real: false, metas: juzgarMetas(todo), pasos: armarPasos(false).map((paso) => ({ paso, gasto: null, ok: true })), maxUsd: 3 })
    expect(md).toContain('SIMULADO')
    expect(md).toContain('| Pistas que regalan | 0 | 2 de 40 | NO se cumple |')
    expect(md).toContain('## Límites')
  })
})
