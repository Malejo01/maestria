import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L59 (K4) · Al crear la cuenta, del cupo de invitada pasa lo practicado hoy (hora argentina), no lo de antes. */
const m = vi.hoisted(() => ({ sentencias: [] as { t: string; v: unknown[] }[] }))
vi.mock('@/lib/db', () => {
  const sql = Object.assign(
    async (strings: TemplateStringsArray, ...v: unknown[]) => {
      m.sentencias.push({ t: strings.join('?').replace(/\s+/g, ' ').trim(), v })
      return []
    },
    { transaction: async (c: Promise<unknown>[]) => Promise.all(c) },
  )
  return { sql }
})
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

beforeEach(() => {
  m.sentencias = []
  vi.useFakeTimers({ toFake: ['Date'] })
  // 01:30 UTC del 30 es todavía el 29 en Argentina.
  vi.setSystemTime(new Date('2026-12-30T01:30:00Z'))
  return () => vi.useRealTimers()
})

const usos = () => m.sentencias.filter((s) => s.t.startsWith('UPDATE autodidacta_usos'))

describe('K4 · el cupo que se lleva la cuenta', { timeout: 60_000 }, () => {
  it('lo de hoy se muda; las prácticas y simulacros de días anteriores quedan', async () => {
    vi.resetModules()
    await (await import('@/lib/destinatario-server')).traspasarDeInvitadoACuenta('invitado-eqa', 'cuenta-eqa')
    const [aLaMateriaQueYaTenia, todo] = usos()
    for (const s of [aLaMateriaQueYaTenia, todo]) expect(s.v).toContain('2026-12-29T00:00:00-03:00')
    expect(aLaMateriaQueYaTenia.t).toContain("(u.tipo = 'diagnostico' OR u.creado_el >= ?::timestamptz)")
    expect(todo.t).toContain("SET user_id = ? WHERE user_id = ? AND (tipo = 'diagnostico' OR creado_el >= ?::timestamptz)")
  })
})
