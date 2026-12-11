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
vi.mock('@/lib/ai-usage', () => {
  const fila = { key: 'quiz/generate', calls: 3, inputTokens: 10, outputTokens: 5, errors: 0, costUsd: 0.01 }
  return {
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
