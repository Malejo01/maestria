import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** L62 · Los datos web del alta (URL y user agent) van a Meta solo con MAESTRIA_CAPI_DATOS_WEB=1. Sin ella, nada cambia. */
const h = vi.hoisted(() => ({ cabeceras: new Map<string, string>(), lecturas: 0, falla: false }))
vi.mock('next/headers', () => ({
  headers: async () => {
    h.lecturas++
    if (h.falla) throw new Error('fuera de un pedido')
    return { get: (n: string) => h.cabeceras.get(n) ?? null }
  },
}))

import { enviarEventoMeta, type EventoMeta } from './meta-capi'

const ENV = { META_PIXEL_ID: '123456789', META_CAPI_TOKEN: 'token-ficticio' }
const PRENDIDA = { ...ENV, MAESTRIA_CAPI_DATOS_WEB: '1' }
const UA = 'Mozilla/5.0 (iPhone) Instagram 350'
/** El cuerpo de hoy, letra por letra. */
const DE_HOY =
  '{"data":[{"event_name":"CompleteRegistration","event_time":1800000000,"action_source":"website","event_id":"registro-u1","user_data":{"em":["c54ad7a40a4bd60d51f4097317ca2d97589cbbf78a7bc80b5056bd6a29a132ca"]}}]}'

async function mandado(env: Record<string, string>, evento: EventoMeta = 'CompleteRegistration') {
  const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }))
  await enviarEventoMeta({ evento, email: 'eqa@staging.invalid', userId: 'u1', hito: 'registro' }, env)
  return (f.mock.calls[0][1] as RequestInit).body as string
}
beforeEach(() => {
  vi.useFakeTimers({ now: 1_800_000_000_000, toFake: ['Date'] })
  h.cabeceras = new Map([
    ['user-agent', UA],
    ['referer', 'https://maestria.example/sign-in?rol=docente&utm_source=meta&utm_content=a1&email=eqa%40staging.invalid&callbackUrl=%2Fteacher'],
  ])
  h.lecturas = 0
  h.falla = false
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('sin la variable', () => {
  it.each([[{}], [{ MAESTRIA_CAPI_DATOS_WEB: '0' }], [{ MAESTRIA_CAPI_DATOS_WEB: 'true' }]])('%o: el cuerpo es el de hoy y no se mira el pedido', async (extra) => {
    const cuerpo = await mandado({ ...ENV, ...extra })
    expect(cuerpo).toBe(DE_HOY)
    expect(h.lecturas).toBe(0)
  })
})

describe('con la variable', () => {
  const evento = async (env = PRENDIDA, nombre?: EventoMeta) => JSON.parse(await mandado(env, nombre)).data[0]

  it('suma la URL del alta (solo utm_*) y el user agent, sin fbc ni fbp', async () => {
    const e = await evento()
    expect(e.event_source_url).toBe('https://maestria.example/sign-in?utm_source=meta&utm_content=a1')
    expect(e.user_data.client_user_agent).toBe(UA)
    expect(Object.keys(e.user_data)).toEqual(['em', 'client_user_agent'])
    expect(Object.keys(e)).toEqual(['event_name', 'event_time', 'action_source', 'event_id', 'user_data', 'event_source_url'])
  })
  it.each([
    ['https://maestria.example/teacher/grupos/3393', 'https://maestria.example/'],
    ['https://maestria.example/i/instituto/c/AbC123token', 'https://maestria.example/'],
    ['https://maestria.example/?utm_content=eqa%40staging.invalid&utm_campaign=profes-2027-01#x', 'https://maestria.example/?utm_campaign=profes-2027-01'],
    ['https://usuario:clave@maestria.example/profes/a1', 'https://maestria.example/profes/a1'],
  ])('%s no lleva ids, tokens ni emails', async (referer, esperado) => {
    h.cabeceras.set('referer', referer)
    expect((await evento()).event_source_url).toBe(esperado)
  })
  it('sin referer ni user agent, o sin pedido, sale como hoy', async () => {
    h.cabeceras = new Map()
    expect(await mandado(PRENDIDA)).toBe(DE_HOY)
    vi.restoreAllMocks()
    h.falla = true
    const e = await evento()
    expect(e.event_source_url).toBeUndefined()
    expect(e.user_data.client_user_agent).toBeUndefined()
  })
  it.each(['Purchase', 'StartTrial'] as const)('%s no es el pedido del alta: no suma nada', async (nombre) => {
    const e = await evento(PRENDIDA, nombre)
    expect(e.event_source_url).toBeUndefined()
    expect(e.user_data.client_user_agent).toBeUndefined()
    expect(h.lecturas).toBe(0)
  })
})
