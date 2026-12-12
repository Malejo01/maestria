/**
 * El guard contra un libro de gastos en memoria que contesta las mismas
 * consultas que `ai_usage_log`, con la forma en que las devuelve Neon: los
 * `::float8` y `::int` llegan como número, los timestamps como string. Se
 * verificó contra la base real — un `NUMERIC` sin cast llega como "0", no
 * como 0, y un doble que devolviera números donde Postgres devuelve strings
 * probaría un código que no es el que corre.
 *
 * El escenario que importa no es una llamada suelta sino la secuencia: alguien
 * fabrica invitados (cada uno con su cupo por usuario limpio) y genera hasta
 * que algo lo frena. Sin sub-tope de invitados, lo único que lo frena es el
 * presupuesto global, y para entonces el global también corta a los alumnos
 * logueados.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

interface LedgerRow {
  id: number
  userId: string
  isGuest: boolean
  endpoint: string
  model?: string
  status?: string
  cost: number | null
  createdAt: Date
}

const { state, sqlMock, getViewerMock, captureAiBudgetCutoff } = vi.hoisted(() => {
  const state = { rows: [] as LedgerRow[], nextId: 1 }

  /**
   * Reconoce cada consulta por un fragmento estable de su texto. Si el código
   * manda una consulta que este doble no conoce, el test explota en vez de
   * devolver un `[]` que el código interpretaría como "sin uso".
   */
  const sqlMock = async (strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.join('?')

    if (text.includes('INSERT INTO ai_usage_log')) {
      const [userId, isGuest, endpoint, model] = values as [string, boolean, string, string]
      const row: LedgerRow = { id: state.nextId++, userId, isGuest, endpoint, model, status: 'pending', cost: null, createdAt: new Date() }
      state.rows.push(row)
      return [{ id: row.id }]
    }

    if (text.includes("SET status = 'ok'")) {
      const cost = values[2] as number | null
      const id = values[3] as number
      const row = state.rows.find((r) => r.id === id)
      if (row) {
        row.cost = cost
        row.status = 'ok'
      }
      return []
    }

    if (text.includes("SET status = 'error'")) {
      // LS414: con tokens (`fail(usage)`) trae entrada, salida, costo e id; sin ellos, sólo el id.
      const conGasto = values.length === 4
      const row = state.rows.find((r) => r.id === (values[conGasto ? 3 : 0] as number))
      if (row) {
        row.status = 'error'
        if (conGasto) row.cost = values[2] as number | null
      }
      return []
    }

    if (text.includes('SUM(estimated_cost_usd)')) {
      const sum = (rows: LedgerRow[]) => rows.reduce((acc, r) => acc + (r.cost ?? 0), 0)
      return [
        {
          spent: sum(state.rows),
          guest_spent: sum(state.rows.filter((r) => r.isGuest)),
        },
      ]
    }

    if (text.includes('used_in_day')) {
      const [userId, endpoint] = values as [string, string]
      const mine = state.rows.filter((r) => r.userId === userId && r.endpoint === endpoint)
      const oldest = mine[0]?.createdAt.toISOString() ?? null
      return [{ used_in_day: mine.length, used_in_hour: mine.length, oldest_in_day: oldest, oldest_in_hour: oldest }]
    }

    throw new Error(`Consulta no reconocida por el doble de ai_usage_log: ${text}`)
  }

  return { state, sqlMock, getViewerMock: vi.fn(), captureAiBudgetCutoff: vi.fn() }
})

vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getViewer: getViewerMock }))
const avisarMitadDelTopeDeInvitados = vi.hoisted(() => vi.fn())
vi.mock('@/lib/observability', () => ({ captureAiBudgetCutoff, avisarMitadDelTopeDeInvitados }))

import { guardAiCall, resetDailySpendCache } from '@/lib/ai-guard'
import { DEFAULT_GUEST_DAILY_BUDGET_USD, guestDailyBudgetUsd } from '@/lib/ai-usage'

/** Tokens que dan $0,0111 en gemini-2.5-flash: el promedio medido en producción. */
const AVERAGE_GENERATION = { inputTokens: 4000, outputTokens: 8400 }

function guest(n: number) {
  return { id: `guest_${n}`, role: 'ALUMNO' as const, isGuest: true, displayName: `Invitado ${n}`, email: null }
}

const ALUMNO = { id: '1077', role: 'ALUMNO' as const, isGuest: false, displayName: 'Alumna', email: 'alumna@example.com' }

async function generateAs(viewer: ReturnType<typeof guest> | typeof ALUMNO) {
  getViewerMock.mockResolvedValue(viewer)
  const guard = await guardAiCall({ bucket: 'quiz_generation' })
  if (guard.ok) await guard.finish(AVERAGE_GENERATION)
  return guard
}

const ENV_KEYS = ['AI_DAILY_BUDGET_USD', 'AI_GUEST_DAILY_BUDGET_USD', 'ADMIN_EMAILS'] as const
let savedEnv: Record<string, string | undefined>

beforeEach(() => {
  savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]))
  for (const key of ENV_KEYS) delete process.env[key]
  state.rows = []
  state.nextId = 1
  resetDailySpendCache()
  getViewerMock.mockReset()
  captureAiBudgetCutoff.mockReset()
})

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key]
    else process.env[key] = savedEnv[key]
  }
})

describe('presupuesto de invitados', () => {
  it('invitados fabricados en serie se quedan sin presupuesto y un alumno logueado sigue generando', async () => {
    let blockedGuest: Awaited<ReturnType<typeof guardAiCall>> | null = null

    // Cada invitado nuevo trae su cupo por usuario limpio: es exactamente lo
    // que se consigue repitiendo POST /api/classrooms/join sin cookie.
    for (let n = 0; n < 1000 && !blockedGuest; n += 1) {
      for (let call = 0; call < 3; call += 1) {
        const guard = await generateAs(guest(n))
        if (!guard.ok) {
          blockedGuest = guard
          break
        }
      }
    }

    expect(blockedGuest).not.toBeNull()

    const alumno = await generateAs(ALUMNO)
    expect(alumno.ok).toBe(true)

    // El corte es del sub-tope de invitados, no del global: el gasto total
    // quedó lejos de los $15.
    const total = state.rows.reduce((acc, r) => acc + (r.cost ?? 0), 0)
    expect(total).toBeLessThan(DEFAULT_GUEST_DAILY_BUDGET_USD + 0.05)
  })

  it('el corte al invitado dice qué pasó y cómo seguir, y queda en Sentry con su pool', async () => {
    process.env.AI_GUEST_DAILY_BUDGET_USD = '0.02'

    await generateAs(guest(1))
    await generateAs(guest(2))
    const blocked = await generateAs(guest(3))

    expect(blocked.ok).toBe(false)
    if (blocked.ok) return

    expect(blocked.response.status).toBe(429)
    const body = await blocked.response.json()
    expect(body.guestBudgetExhausted).toBe(true)
    expect(body.error).toMatch(/invitad/i)
    expect(body.error).toMatch(/Google/)

    expect(captureAiBudgetCutoff).toHaveBeenCalledWith(
      expect.objectContaining({ pool: 'guest', bucket: 'quiz_generation', budgetUsd: 0.02 })
    )
  })

  it('LS327b · cada llamada de un invitado le pasa el gasto al aviso de la mitad del tope; el tope no cambia', async () => {
    process.env.AI_GUEST_DAILY_BUDGET_USD = '0.02'
    avisarMitadDelTopeDeInvitados.mockClear()
    const r = await generateAs(guest(1))
    expect(r.ok).toBe(true)
    expect(avisarMitadDelTopeDeInvitados).toHaveBeenCalledWith(expect.objectContaining({ budgetUsd: 0.02 }))
  })

  it('el gasto de invitados sigue sumando al global: es un sub-tope, no una bolsa aparte', async () => {
    process.env.AI_GUEST_DAILY_BUDGET_USD = '10'
    process.env.AI_DAILY_BUDGET_USD = '0.03'

    await generateAs(guest(1))
    await generateAs(guest(2))
    await generateAs(guest(3))

    // $0,033 de invitados ya agotó el global de $0,03 aunque el de invitados
    // tenga margen: el alumno también queda afuera.
    const alumno = await generateAs(ALUMNO)
    expect(alumno.ok).toBe(false)
    if (alumno.ok) return
    expect(alumno.response.status).toBe(503)
    expect(captureAiBudgetCutoff).toHaveBeenCalledWith(expect.objectContaining({ pool: 'global' }))
  })
})

describe('P4 · cobrarA: la práctica extra cuenta en el límite del docente', () => {
  it('la fila de uso y el límite son del docente, aunque la pida un invitado', async () => {
    getViewerMock.mockResolvedValue(guest(77))
    const guard = await guardAiCall({ bucket: 'quiz_generation', cobrarA: { id: 'docente-9', email: 'docente@example.com' } })
    expect(guard.ok).toBe(true)
    if (guard.ok) await guard.finish(AVERAGE_GENERATION)
    const fila = state.rows.at(-1)!
    expect([fila.userId, fila.isGuest]).toEqual(['docente-9', false])
    expect(state.rows.some((r) => r.userId === 'guest_77')).toBe(false)
  })

  it('sin identidad de quien pide, igual 401: cobrarle a otro no saltea el ingreso', async () => {
    getViewerMock.mockResolvedValue(null)
    const guard = await guardAiCall({ bucket: 'quiz_generation', cobrarA: { id: 'docente-9', email: null } })
    expect(guard.ok).toBe(false)
    if (!guard.ok) expect(guard.response.status).toBe(401)
  })
})

describe('guestDailyBudgetUsd', () => {
  it('usa $3 por defecto y acepta sólo números positivos', () => {
    expect(guestDailyBudgetUsd()).toBe(DEFAULT_GUEST_DAILY_BUDGET_USD)
    expect(DEFAULT_GUEST_DAILY_BUDGET_USD).toBe(3)

    process.env.AI_GUEST_DAILY_BUDGET_USD = 'tres'
    expect(guestDailyBudgetUsd()).toBe(3)

    process.env.AI_GUEST_DAILY_BUDGET_USD = '0'
    expect(guestDailyBudgetUsd()).toBe(3)

    process.env.AI_GUEST_DAILY_BUDGET_USD = '1.5'
    expect(guestDailyBudgetUsd()).toBe(1.5)
  })
})

describe('respaldo automático (AH3)', () => {
  const info = (a = 'claude-haiku-5-5') => ({ de: AI_MODEL_ID, a, error: new Error('429') })
  let AI_MODEL_ID = ''
  beforeEach(async () => {
    AI_MODEL_ID = (await import('@/lib/ai-model')).AI_MODEL
  })

  it('el principal nunca anduvo: su fila queda en error y la del respaldo, ok con SU modelo y SU precio', async () => {
    getViewerMock.mockResolvedValue(ALUMNO)
    const guard = await guardAiCall({ bucket: 'feedback', uso: 'pista' })
    if (!guard.ok) throw new Error('debía pasar')
    expect(state.rows.map((r) => r.model)).toEqual([AI_MODEL_ID])

    const terminar = (await guard.alRespaldo!(info())) as (r: { ok: boolean; usage?: { inputTokens: number; outputTokens: number } }) => Promise<void>
    expect(state.rows.map((r) => [r.model, r.status])).toEqual([[AI_MODEL_ID, 'pending'], ['claude-haiku-5-5', 'pending']])
    await terminar({ ok: true, usage: { inputTokens: 1000, outputTokens: 1000 } })
    // El SDK devuelve el uso de la llamada que funcionó; la request lo suma y lo manda a finish.
    await guard.finish({ inputTokens: 1000, outputTokens: 1000 })

    expect(state.rows.map((r) => [r.model, r.status])).toEqual([[AI_MODEL_ID, 'error'], ['claude-haiku-5-5', 'ok']])
    expect(state.rows[1].cost).toBeCloseTo(0.0006, 6) // Haiku 0,10 / 0,50, no el de Gemini
  })

  it('dos llamadas (revancha): la 1.ª cae al respaldo y anda, la 2.ª falla: la fila del respaldo sigue ok', async () => {
    getViewerMock.mockResolvedValue(ALUMNO)
    const guard = await guardAiCall({ bucket: 'feedback', uso: 'revancha' })
    if (!guard.ok) throw new Error('debía pasar')
    const terminar = (await guard.alRespaldo!(info())) as (r: { ok: boolean; usage?: { inputTokens: number; outputTokens: number } }) => Promise<void>
    await terminar({ ok: true, usage: { inputTokens: 500, outputTokens: 500 } })
    await guard.fail()
    expect(state.rows.map((r) => [r.model, r.status])).toEqual([[AI_MODEL_ID, 'error'], ['claude-haiku-5-5', 'ok']])
  })

  it('dos llamadas: una al respaldo y otra con el principal: cada tramo se cobra con su modelo', async () => {
    getViewerMock.mockResolvedValue(ALUMNO)
    const guard = await guardAiCall({ bucket: 'feedback', uso: 'revancha' })
    if (!guard.ok) throw new Error('debía pasar')
    const terminar = (await guard.alRespaldo!(info())) as (r: { ok: boolean; usage?: { inputTokens: number; outputTokens: number } }) => Promise<void>
    await terminar({ ok: true, usage: { inputTokens: 1000, outputTokens: 1000 } })
    await guard.finish({ inputTokens: 3000, outputTokens: 1500 }) // 1000/1000 del respaldo + 2000/500 del principal
    expect(state.rows[0]).toMatchObject({ model: AI_MODEL_ID, status: 'ok' })
    expect(state.rows[1]).toMatchObject({ model: 'claude-haiku-5-5', status: 'ok' })
  })

  it('si el respaldo también falla, su fila queda en error', async () => {
    getViewerMock.mockResolvedValue(ALUMNO)
    const guard = await guardAiCall({ bucket: 'feedback', uso: 'pista' })
    if (!guard.ok) throw new Error('debía pasar')
    const terminar = (await guard.alRespaldo!(info())) as (r: { ok: boolean }) => Promise<void>
    await terminar({ ok: false })
    await guard.fail()
    expect(state.rows.map((r) => r.status)).toEqual(['error', 'error'])
  })
})

describe('LS414 · fail(usage) anota lo que gastó la llamada que falló', () => {
  it('con tokens: la fila queda en error pero con su costo', async () => {
    getViewerMock.mockResolvedValue(ALUMNO)
    const guard = await guardAiCall({ bucket: 'feedback', uso: 'pista' })
    if (!guard.ok) throw new Error('debía pasar')
    await guard.fail({ inputTokens: 1000, outputTokens: 8000 })
    expect(state.rows[0].status).toBe('error')
    expect(state.rows[0].cost).toBeGreaterThan(0)
  })

  it('sin uso, o con uso en cero: la fila queda en error sin costo, como siempre', async () => {
    getViewerMock.mockResolvedValue(ALUMNO)
    const guard = await guardAiCall({ bucket: 'feedback', uso: 'pista' })
    if (!guard.ok) throw new Error('debía pasar')
    await guard.fail({ inputTokens: 0, outputTokens: 0 })
    expect(state.rows[0]).toMatchObject({ status: 'error', cost: null })
  })

  it('no pisa una fila ya cerrada bien: la anotación va una sola vez', async () => {
    getViewerMock.mockResolvedValue(ALUMNO)
    const guard = await guardAiCall({ bucket: 'feedback', uso: 'pista' })
    if (!guard.ok) throw new Error('debía pasar')
    await guard.finish({ inputTokens: 1000, outputTokens: 1000 })
    const costo = state.rows[0].cost
    await guard.fail({ inputTokens: 1000, outputTokens: 8000 })
    expect(state.rows[0]).toMatchObject({ status: 'ok', cost: costo })
  })
})

describe('LS240b · finish y fail cierran la fila una sola vez', () => {
  it('fail después de fail: la segunda no hace nada', async () => {
    getViewerMock.mockResolvedValue(ALUMNO)
    const guard = await guardAiCall({ bucket: 'feedback', uso: 'pista' })
    if (!guard.ok) throw new Error('debía pasar')
    await guard.fail()
    await guard.fail()
    expect(state.rows.map((r) => r.status)).toEqual(['error'])
  })

  it('fail después de finish (el catch externo de una ruta que ya cerró bien): la fila sigue ok y con su costo', async () => {
    getViewerMock.mockResolvedValue(ALUMNO)
    const guard = await guardAiCall({ bucket: 'feedback', uso: 'pista' })
    if (!guard.ok) throw new Error('debía pasar')
    await guard.finish({ inputTokens: 1000, outputTokens: 1000 })
    await guard.fail()
    expect(state.rows[0].status).toBe('ok')
    expect(state.rows[0].cost).not.toBeNull()
  })

  it('finish después de finish: no vuelve a cerrar ni a sumar al gasto', async () => {
    getViewerMock.mockResolvedValue(ALUMNO)
    const guard = await guardAiCall({ bucket: 'feedback', uso: 'pista' })
    if (!guard.ok) throw new Error('debía pasar')
    await guard.finish({ inputTokens: 1000, outputTokens: 1000 })
    const costo = state.rows[0].cost
    await guard.finish({ inputTokens: 9000, outputTokens: 9000 })
    expect(state.rows[0].cost).toBe(costo)
  })

  it('finish lanza: el flag se suelta y un fail posterior marca la fila como error', async () => {
    getViewerMock.mockResolvedValue(ALUMNO)
    const guard = await guardAiCall({ bucket: 'feedback', uso: 'pista' })
    if (!guard.ok) throw new Error('debía pasar')
    const uso = {
      get inputTokens(): number {
        throw new Error('usage roto')
      },
      outputTokens: 1,
    }
    await expect(guard.finish(uso as never)).rejects.toThrow('usage roto')
    expect(state.rows[0].status).toBe('pending')
    await guard.fail()
    expect(state.rows[0].status).toBe('error')
  })
})
