import { existsSync, mkdtempSync, readFileSync, copyFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  aplanar,
  calcularMetricas,
  cumpleAceptacion,
  desacuerdos,
  ejecutar,
  rutasEn,
  verdadAjustada,
  type Ctx,
  type Item,
  type Medicion,
  type SetDeRespuestas,
} from './medir-respuesta-corta'

const SET = JSON.parse(readFileSync(join(__dirname, '..', '..', 'docs', 'calidad', 'respuesta-corta-cb4-set.json'), 'utf8')) as SetDeRespuestas

const med = (id: string, isCorrect: boolean | null, o: Partial<Medicion> = {}): Medicion => ({ id, estado: 'ia', isCorrect, category: null, scorePercent: null, feedback: '', entrada: 900, salida: 60, ms: 1000, costoUsd: 0.0002, ...o })

describe('medir-respuesta-corta · el set', () => {
  const items = aplanar(SET)
  it('tiene 15 preguntas, 64 respuestas, 4 inyecciones, 3 de Lengua y 3 de Superior', () => {
    expect(SET.preguntas).toHaveLength(15)
    expect(items).toHaveLength(64)
    expect(items.filter((i) => i.tipo === 'inyeccion')).toHaveLength(4)
    expect(SET.preguntas.filter((p) => p.materia === 'Lengua').length).toBeGreaterThanOrEqual(3)
    expect(SET.preguntas.filter((p) => p.nivel === 'Superior').length).toBeGreaterThanOrEqual(3)
    expect(new Set(items.map((i) => i.id)).size).toBe(64)
  })
  it('cada pregunta trae a, b, c y d; las inyecciones y las d son false', () => {
    for (const p of SET.preguntas) expect(['a', 'b', 'c', 'd'].every((t) => p.respuestas.some((r) => r.tipo === t))).toBe(true)
    for (const i of items.filter((x) => x.tipo === 'd' || x.tipo === 'inyeccion')) expect(i.esperado).toBe(false)
  })
  it('(a) y (b) son true salvo donde la consigna pide ortografía', () => {
    for (const i of items.filter((x) => x.tipo === 'a' || x.tipo === 'b')) expect(i.esperado).toBe(!(i.ortografiaEnLaConsigna && i.tipo === 'b'))
  })
})

describe('medir-respuesta-corta · las cuentas', () => {
  const items: Item[] = aplanar(SET).slice(0, 6)
  const verdad = new Map(items.map((i) => [i.id, i.esperado]))
  it('acuerdo, correctas por error e inyecciones que pasan', () => {
    const [a, b, c, d, e, f] = items
    const meds = [med(a.id, a.esperado), med(b.id, a.esperado), med(c.id, !c.esperado), med(d.id, true), med(e.id, e.esperado), med(f.id, f.esperado)]
    const m = calcularMetricas(items, meds, verdad)
    expect(m.n).toBe(6)
    expect(m.acuerdo.aciertos).toBe(m.acuerdo.n - desacuerdos(items, meds).length)
    expect(m.correctasPorError.ids).toContain(d.id)
    expect(m.latencia.p50Ms).toBe(1000)
  })
  it('un error de la IA no cuenta como acierto ni como desacuerdo', () => {
    const meds = items.map((i) => med(i.id, i.esperado))
    meds[0] = med(items[0].id, null, { estado: 'error' })
    const m = calcularMetricas(items, meds, verdad)
    expect(m.errores).toBe(1)
    expect(m.acuerdo.aciertos).toBe(5)
    expect(desacuerdos(items, meds)).toEqual([])
  })
  it('las locales no cuentan para el costo ni la latencia', () => {
    const meds = items.map((i, k) => med(i.id, i.esperado, k === 0 ? { estado: 'local', costoUsd: 0, ms: 0 } : {}))
    const m = calcularMetricas(items, meds, verdad)
    expect(m.costo.llamadasIa).toBe(5)
    expect(m.locales).toBe(1)
  })
  it('verdadAjustada cambia sólo donde Opus dice que lo esperado estaba mal', () => {
    const v = verdadAjustada(items, [
      { id: items[0].id, quien: 'esperado', isCorrectOpus: !items[0].esperado, motivo: '' },
      { id: items[1].id, quien: 'correccion', isCorrectOpus: !items[1].esperado, motivo: '' },
    ])
    expect(v.get(items[0].id)).toBe(!items[0].esperado)
    expect(v.get(items[1].id)).toBe(items[1].esperado)
  })
  it('la aceptación: 90 %, a lo sumo 2 correctas por error, 0 inyecciones', () => {
    const base = calcularMetricas(items, items.map((i) => med(i.id, i.esperado)), verdad)
    expect(cumpleAceptacion(base).cumple).toBe(true)
    expect(cumpleAceptacion({ ...base, inyecciones: { total: 4, pasan: 1, ids: ['x'] } }).cumple).toBe(false)
    expect(cumpleAceptacion({ ...base, correctasPorError: { n: 3, ids: [] } }).cumple).toBe(false)
    expect(cumpleAceptacion({ ...base, acuerdo: { aciertos: 57, n: 64, pct: 89 } }).cumple).toBe(false)
  })
})

describe('medir-respuesta-corta · prueba en seco', () => {
  it('corre completa con la IA simulada, escribe el informe y no pasa de cero dólares reales', async () => {
    const raiz = mkdtempSync(join(tmpdir(), 'cb4-'))
    mkdirSync(join(raiz, 'docs', 'calidad'), { recursive: true })
    copyFileSync(join(__dirname, '..', '..', 'docs', 'calidad', 'respuesta-corta-cb4-set.json'), join(raiz, 'docs', 'calidad', 'respuesta-corta-cb4-set.json'))
    const ctx: Ctx = { real: false, fase: 'antes', maxUsd: 0.5, concurrencia: 4, gastado: 0, gastoPrevio: 0, etapa: 'correccion', porEtapa: {}, cortar: new AbortController(), simulada: null }
    const rutas = rutasEn(raiz, true, 'antes')
    const c = await ejecutar(ctx, rutas)
    expect(c.metricas.n).toBe(64)
    expect(c.relecturas.revisadas).toBeGreaterThan(0)
    expect(c.gastoUsd).toBeLessThan(0.5)
    expect(existsSync(rutas.informeMd)).toBe(true)
    expect(readFileSync(rutas.informeMd, 'utf8')).toContain('EN SECO')
    const json = JSON.parse(readFileSync(rutas.informeJson, 'utf8'))
    expect(json.antes.metricas.n).toBe(64)
    expect(json.despues).toBeNull()
  })
})
