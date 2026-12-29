import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ sql: vi.fn(), captura: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: (t: TemplateStringsArray, ...v: unknown[]) => m.sql(t.join('?'), v) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.captura }))

import { cambioDeFecha } from './cambio-de-fecha'
import { anotarCambioDeFecha } from './cambio-de-fecha-server'

const AHORA = new Date('2026-12-29T12:00:00Z')
const con = (dueAt: string | null, opensAt: string | null = null) => ({ opensAt, dueAt })
const AYER = '2026-12-28T12:00:00Z'
const MANANA = '2026-12-30T12:00:00Z'
const EN_DIEZ_DIAS = '2027-01-08T12:00:00Z'

describe('EQE6.2 · qué cambio se avisa', () => {
  it.each([
    ['se corre el cierre', con(MANANA), con(EN_DIEZ_DIAS), 'fecha'],
    ['se adelanta el cierre', con(EN_DIEZ_DIAS), con(MANANA), 'fecha'],
    ['se le pone cierre', con(null), con(MANANA), 'fecha'],
    ['se le saca el cierre', con(MANANA), con(null), 'fecha'],
    ['se reabre con fecha', con(AYER), con(MANANA), 'reabierta'],
    ['se reabre sin fecha', con(AYER), con(null), 'reabierta'],
    ['la misma fecha con otros segundos', con(MANANA), con('2026-12-30T12:00:30Z'), null],
    ['se cierra', con(MANANA), con(AYER), null],
    ['sin cambios en el cierre', con(MANANA, AYER), con(MANANA), null],
    ['todavía no abrió', con(EN_DIEZ_DIAS, MANANA), con(MANANA, MANANA), null],
    ['se posterga la apertura', con(MANANA), con(EN_DIEZ_DIAS, MANANA), null],
  ])('%s', (_que, antes, despues, esperado) => {
    expect(cambioDeFecha(antes, despues, AHORA)).toBe(esperado)
  })
})

describe('EQE6.2 · anotarlo', () => {
  const futuro = (dias: number) => new Date(Date.now() + dias * 86_400_000)
  const guardados = () => m.sql.mock.calls.filter(([t]) => String(t).startsWith('UPDATE'))
  let con090 = true
  beforeEach(() => {
    con090 = true
    m.sql.mockReset().mockImplementation(async (t: string) => (t.includes('information_schema') ? [{ esta: con090 }] : []))
    m.captura.mockReset()
  })

  it('escribe el cambio de esa tarea; si no cambió nada, no toca la base', async () => {
    await anotarCambioDeFecha(9, { opens_at: null, due_at: futuro(1) }, { opens_at: null, due_at: futuro(5) })
    expect(guardados()[0][1]).toEqual(['fecha', 9])
    m.sql.mockClear()
    const misma = futuro(1)
    await anotarCambioDeFecha(9, { opens_at: null, due_at: misma }, { opens_at: null, due_at: misma })
    expect(m.sql).not.toHaveBeenCalled()
  })

  it('sin la 090 no escribe, y si falla no tumba el guardado de la fecha', async () => {
    con090 = false
    await anotarCambioDeFecha(9, { opens_at: null, due_at: futuro(1) }, { opens_at: null, due_at: futuro(5) })
    expect(guardados()).toHaveLength(0)
    con090 = true
    m.sql.mockImplementation(async (t: string) => {
      if (t.includes('information_schema')) return [{ esta: true }]
      throw new Error('se cayó')
    })
    await expect(anotarCambioDeFecha(9, { opens_at: null, due_at: futuro(1) }, { opens_at: null, due_at: futuro(5) })).resolves.toBeUndefined()
    expect(m.captura).toHaveBeenCalledTimes(1)
  })
})
