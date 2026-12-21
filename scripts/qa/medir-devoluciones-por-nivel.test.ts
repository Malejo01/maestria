import { describe, expect, it } from 'vitest'
import { CASOS, chequear, idsDeCasos } from './medir-devoluciones-por-nivel'

describe('medir-devoluciones-por-nivel (partes puras)', () => {
  it('idsDeCasos: id fijo por posición dentro del nivel, único y sin huecos', () => {
    const ids = idsDeCasos(CASOS)
    expect(ids).toHaveLength(CASOS.length)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids[0]).toBe('primario-01')
    expect(idsDeCasos([{ nivel: 'a' }, { nivel: 'b' }, { nivel: 'a' }])).toEqual(['a-01', 'b-01', 'a-02'])
  })

  it('felicita: no se dispara dentro de otra palabra (límites con Unicode)', () => {
    const caso = CASOS[0]
    const base = (s: string) => chequear(`## 1. x\n${s}\n## 2. y\n## 3. z\n## 4. w`, caso, () => false)
    expect(base('Fue un buen trabajo del grupo.').felicita).toBe(true)
    expect(base('Una situación genialísima.').felicita).toBe(false)
    expect(base('Lo hiciste GENIAL, pero no.').felicita).toBe(true)
  })
})

// CZ4 · opciones nuevas: 10 casos por nivel y tope de gasto de la generación.
describe('medir-devoluciones-por-nivel (CZ4: --por-nivel, --max-usd)', () => {
  it('seleccionarPorNivel: los primeros N de cada nivel, con el id de siempre (los 30 de CF5)', async () => {
    const { seleccionarPorNivel } = await import('./medir-devoluciones-por-nivel')
    const sel = seleccionarPorNivel(CASOS, 10)
    expect(sel).toHaveLength(30)
    for (const nv of ['primario', 'secundario', 'superior']) {
      const ids = sel.filter((s) => s.caso.nivel === nv).map((s) => s.id)
      expect(ids).toEqual(Array.from({ length: 10 }, (_, i) => `${nv}-${String(i + 1).padStart(2, '0')}`))
    }
    // el id coincide con idsDeCasos sobre el banco entero
    const todos = idsDeCasos(CASOS)
    for (const s of sel) expect(todos[CASOS.indexOf(s.caso)]).toBe(s.id)
  })

  it('seleccionarPorNivel: sin N devuelve todo el banco; con N mayor que el banco, no inventa casos', async () => {
    const { seleccionarPorNivel } = await import('./medir-devoluciones-por-nivel')
    expect(seleccionarPorNivel(CASOS, null)).toHaveLength(CASOS.length)
    expect(seleccionarPorNivel(CASOS, 500)).toHaveLength(CASOS.length)
  })

  it('leerOpciones: lee --por-nivel y --max-usd y rechaza valores que no sirven', async () => {
    const { leerOpciones } = await import('./medir-devoluciones-por-nivel')
    expect(leerOpciones(['--env=staging'])).toMatchObject({ porNivel: null, maxUsd: null, stream: false, soloClaude: false })
    expect(leerOpciones(['--por-nivel=10', '--max-usd=0.10', '--stream', '--solo-claude', '--json=a.json'])).toMatchObject({
      porNivel: 10, maxUsd: 0.1, stream: true, soloClaude: true, json: 'a.json',
    })
    expect(() => leerOpciones(['--por-nivel=0'])).toThrow(/por-nivel/)
    expect(() => leerOpciones(['--por-nivel=2.5'])).toThrow(/por-nivel/)
    expect(() => leerOpciones(['--max-usd=0'])).toThrow(/max-usd/)
    expect(() => leerOpciones(['--max-usd=abc'])).toThrow(/max-usd/)
  })

  it('percentil: p50 y p90 por rango más cercano; vacío da null', async () => {
    const { percentil } = await import('./medir-devoluciones-por-nivel')
    expect(percentil([], 50)).toBeNull()
    expect(percentil([5], 90)).toBe(5)
    const v = [10, 1, 2, 3, 4, 5, 6, 7, 8, 9]
    expect(percentil(v, 50)).toBe(5)
    expect(percentil(v, 90)).toBe(9)
  })

  it('cortaPorTope: el Budget corta DESPUÉS de la llamada que lo pasa, y no antes', async () => {
    const { Budget, BudgetExceededError } = await import('./lib/budget')
    const b = new Budget(0.1)
    b.add(0.06, 'a')
    expect(() => b.add(0.05, 'b')).toThrow(BudgetExceededError)
  })

  it('un corte por largo (finishReason length) no cuenta como devolución', async () => {
    const { esCortePorLargo } = await import('./medir-devoluciones-por-nivel')
    expect(esCortePorLargo('length')).toBe(true)
    expect(esCortePorLargo('stop')).toBe(false)
    expect(esCortePorLargo(undefined)).toBe(false)
  })
})
