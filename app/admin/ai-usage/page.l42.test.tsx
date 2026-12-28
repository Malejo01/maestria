// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'

/** L42 · C544, C545 y C552: solo presentación de /admin/ai-usage. */
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => ({ email: 'a@x' }) }))
vi.mock('@/lib/valoraciones-server', () => ({ resumenDeValoraciones: async () => null }))
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND') } }))
const datos = vi.hoisted(() => ({ hoyUsd: 0, sinCosto: 52 }))
vi.mock('@/lib/ai-usage', () => {
  const fila = { calls: 3, inputTokens: 10, outputTokens: 5, errors: 0, costUsd: 0.01 }
  return {
    guestDailyBudgetUsd: () => 3,
    readDailySpend: async () => null,
    readAiUsageReport: async () => ({
      spendTodayUsd: datos.hoyUsd,
      spendWeekUsd: 0,
      spendMonthUsd: 1,
      callsToday: 0,
      budgetUsd: 5,
      unpricedCalls: datos.sinCosto,
      daily: [{ day: '2026-12-28', daysAgo: 0, calls: 1, costUsd: 0.01, errors: 0 }],
      byEndpoint: [{ ...fila, key: 'quiz_generation' }, { ...fila, key: 'funcion_nueva' }],
      byModel: [{ ...fila, key: 'modelo-de-prueba' }],
    }),
  }
})

import AiUsagePage from './page'
import { AI_BUCKETS } from '@/lib/ai-rate-limit'
import { USO_DE_IA } from '@/lib/textos'

afterEach(() => {
  cleanup()
  datos.hoyUsd = 0
  datos.sinCosto = 52
})

const tarjeta = (etiqueta: string) => screen.getByText(etiqueta).parentElement!

describe('C544 · las llamadas sin costo medido son de 30 días', () => {
  it('salen de «Llamadas hoy» y van en «Últimos 30 días»', async () => {
    render(await AiUsagePage())
    expect(tarjeta('Llamadas hoy').textContent).not.toContain('sin costo medido')
    expect(tarjeta('Últimos 30 días').textContent).toContain('52 llamadas sin costo medido')
  })
  it('singular, y sin ninguna no dice nada', async () => {
    datos.sinCosto = 1
    render(await AiUsagePage())
    expect(tarjeta('Últimos 30 días').textContent).toContain('1 llamada sin costo medido')
    cleanup()
    datos.sinCosto = 0
    render(await AiUsagePage())
    expect(document.body.textContent).not.toContain('sin costo medido')
  })
})

describe('C545 · el encabezado y el tope, en castellano', () => {
  it('sin archivos, thinking tokens ni Google', async () => {
    render(await AiUsagePage())
    const encabezado = document.querySelector('header')!.textContent!
    expect(encabezado).toContain('Gasto estimado de los últimos 30 días, calculado con la tarifa de cada modelo. Es una estimación: la factura de cada proveedor puede diferir.')
    expect(encabezado).not.toMatch(/Google|thinking|ai-usage/)
  })
  it('con el tope alcanzado', async () => {
    datos.hoyUsd = 5
    render(await AiUsagePage())
    expect(document.querySelector('[data-tope-alcanzado]')?.textContent).toBe(
      'Se alcanzó el tope de hoy: la IA no responde hasta que pasen 24 h desde el gasto. Para subirlo, cambiá AI_DAILY_BUDGET_USD.',
    )
  })
})

describe('C552 · nombres en vez de ids', () => {
  const tabla = (titulo: string) => within(screen.getByRole('region', { name: `Tabla: ${titulo}` }))

  it('columna «Función» con el nombre; la que no tiene nombre muestra su id', async () => {
    render(await AiUsagePage())
    const t = tabla('Por función')
    expect(t.getByRole('columnheader', { name: 'Función' })).toBeTruthy()
    expect(t.getByRole('rowheader', { name: USO_DE_IA.funciones.quiz_generation })).toBeTruthy()
    expect(t.getByRole('rowheader', { name: 'funcion_nueva' })).toBeTruthy()
    expect(t.queryByText('quiz_generation')).toBeNull()
  })
  it('columna «Modelo» en la otra', async () => {
    render(await AiUsagePage())
    expect(tabla('Por modelo').getByRole('columnheader', { name: 'Modelo' })).toBeTruthy()
    expect(tabla('Por modelo').getByRole('rowheader', { name: 'modelo-de-prueba' })).toBeTruthy()
  })
  it('todo lo que se anota en ai_usage_log tiene nombre', () => {
    for (const id of [...AI_BUCKETS, 'verificar_pregunta']) expect(Object.keys(USO_DE_IA.funciones)).toContain(id)
  })
  it('las barras van en bg-accion', async () => {
    render(await AiUsagePage())
    expect(document.querySelector('li span[aria-hidden="true"] > span')?.className).toContain('bg-accion')
  })
})
