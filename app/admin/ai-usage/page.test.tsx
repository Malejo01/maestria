// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => ({ email: 'a@x' }) }))
vi.mock('@/lib/valoraciones-server', () => ({ resumenDeValoraciones: async () => null }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
const gasto = vi.hoisted(() => ({ guestUsd: 0, totalUsd: 0, falla: false }))
vi.mock('@/lib/ai-usage', () => {
  const fila = { key: 'quiz/generate', calls: 3, inputTokens: 10, outputTokens: 5, errors: 0, costUsd: 0.01 }
  return {
    guestDailyBudgetUsd: () => 3,
    readDailySpend: async () => {
      if (gasto.falla) throw new Error("base caída")
      return { guestUsd: gasto.guestUsd, totalUsd: gasto.totalUsd }
    },
    readAiUsageReport: async () => ({
      spendTodayUsd: 0,
      spendWeekUsd: 0,
      spendMonthUsd: 0,
      callsToday: 0,
      budgetUsd: 5,
      unpricedCalls: 0,
      daily: [],
      byEndpoint: [fila],
      byModel: [{ ...fila, key: 'modelo-de-prueba' }],
    }),
  }
})

import AiUsagePage from './page'
import { ADMIN_EL_PILOTO } from '@/lib/textos'

afterEach(cleanup)

describe('/admin/ai-usage · LS195: tablas que scrollean de costado', () => {
  it('cada tabla va en una región con nombre que se alcanza con el teclado', async () => {
    render(await AiUsagePage())
    for (const titulo of ['Por endpoint', 'Por modelo']) {
      const region = screen.getByRole('region', { name: `Tabla: ${titulo}` })
      expect(region.getAttribute('tabindex')).toBe('0')
      expect(region.className).toContain('overflow-x-auto')
      expect(region.className).toContain('focus-visible:outline')
      expect(region.querySelector('table')).toBeTruthy()
    }
  })
})

describe('/admin/ai-usage · CY2: el pozo de invitados', () => {
  it('una tarjeta con lo que gastaron los invitados y el porcentaje de su pozo', async () => {
    gasto.guestUsd = 1.5
    render(await AiUsagePage())
    expect(screen.getByText(ADMIN_EL_PILOTO.invitados.etiqueta)).toBeTruthy()
    expect(screen.getByText(ADMIN_EL_PILOTO.invitados.pista(50, 'US$ 3,00'), { exact: false })).toBeTruthy()
    expect(document.querySelector('[data-pozo-de-invitados-alcanzado]')).toBeNull()
  })
  it('con el pozo alcanzado, el aviso de los 429 y la variable', async () => {
    gasto.guestUsd = 3
    render(await AiUsagePage())
    const aviso = document.querySelector('[data-pozo-de-invitados-alcanzado]')
    expect(aviso?.textContent).toBe(ADMIN_EL_PILOTO.invitados.alcanzado('AI_GUEST_DAILY_BUDGET_USD'))
    expect(aviso?.textContent).toContain('429')
  })
  it('si la lectura del pozo falla, la tarjeta y el aviso no se dibujan y el resto de la página sigue', async () => {
    gasto.falla = true
    try {
      render(await AiUsagePage())
      expect(screen.queryByText(ADMIN_EL_PILOTO.invitados.etiqueta)).toBeNull()
      expect(document.querySelector('[data-pozo-de-invitados-alcanzado]')).toBeNull()
      expect(screen.getByText('Últimos 7 días')).toBeTruthy()
    } finally {
      gasto.falla = false
    }
  })
})
