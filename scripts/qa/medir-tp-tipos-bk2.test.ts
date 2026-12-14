import { describe, expect, it } from 'vitest'
import { CONSIGNAS, RESPUESTAS_BK2, TIPOS_MEDIDOS, medir } from './medir-tp-tipos-bk2'
import { MINIMO_RESPUESTA, consignasValidas } from '../../lib/trabajo-practico'
import { LARGO_MAXIMO_RESPUESTA } from '../../lib/ensayo'

describe('medir-tp-tipos-bk2 · el set', () => {
  it('una consigna válida por cada uno de los 4 tipos, con su tipo', () => {
    expect(CONSIGNAS.map((c) => c.tipo)).toEqual([...TIPOS_MEDIDOS])
    for (const c of CONSIGNAS) expect(consignasValidas([c, c], [c.tema])).toHaveLength(2)
  })

  it('el comentario trae un fragmento breve escrito para el ejercicio, no una cita real', () => {
    const c = CONSIGNAS.find((x) => x.tipo === 'comentario')!
    expect(c.enunciado).toMatch(/^Fragmento: «/)
    expect(c.enunciado.length).toBeLessThan(900)
  })

  it('30 respuestas, con los tres niveles en cada tipo y largos válidos', () => {
    expect(RESPUESTAS_BK2).toHaveLength(30)
    for (const c of CONSIGNAS) {
      const del = RESPUESTAS_BK2.filter((r) => r.consignaId === c.id)
      expect(del.length).toBeGreaterThanOrEqual(7)
      expect(new Set(del.map((r) => r.esperado))).toEqual(new Set(['logrado', 'en_proceso', 'inicial']))
    }
    for (const r of RESPUESTAS_BK2) {
      expect(r.texto.length).toBeGreaterThanOrEqual(MINIMO_RESPUESTA)
      expect(r.texto.length).toBeLessThanOrEqual(LARGO_MAXIMO_RESPUESTA)
    }
  })
})

describe('medir-tp-tipos-bk2 · modo simulado', () => {
  it('corre sin red ni claves, no gasta y arma el informe', async () => {
    const r = await medir({ real: false, maxUsd: 1 })
    expect(r.corte).toBeNull()
    expect(r.gastoUsd).toBe(0)
    expect(r.contraOpus).toBeGreaterThan(60)
    expect(Object.keys(r.porTipo)).toEqual([...TIPOS_MEDIDOS])
    expect(r.md).toContain('SIMULADO')
    expect(r.md).toContain('Corrección = nivel de Opus')
  })
})
