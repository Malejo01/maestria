import { afterEach, describe, expect, it, vi } from 'vitest'
import { cuerpoDelEvento, enviarEventoMeta, eventIdDe, hashearEmail } from './meta-capi'

const PEDIDO = { evento: 'CompleteRegistration' as const, email: '  Docente.Ficticia@Example.com ', userId: 'u1', hito: 'registro' }
const ENV = { META_PIXEL_ID: '123456789', META_CAPI_TOKEN: 'token-secreto-ficticio' }

afterEach(() => vi.restoreAllMocks())

describe('meta-capi (AW3)', () => {
  it('hashea el email normalizado con SHA-256 (vector conocido)', () => {
    // sha256("test@example.com")
    const esperado = '973dfe463ec85785f5f95af5ba3906eedb2d931c24e69824a89ea65dba4e813b'
    expect(hashearEmail('test@example.com')).toBe(esperado)
    expect(hashearEmail('  TEST@Example.COM ')).toBe(esperado)
  })

  it('event_id determinístico', () => {
    expect(eventIdDe('registro', 'u1')).toBe('registro-u1')
  })

  it('sin variables no llama a fetch', async () => {
    const f = vi.spyOn(globalThis, 'fetch')
    expect(await enviarEventoMeta(PEDIDO, {})).toEqual({ enviado: false, motivo: 'apagado' })
    expect(await enviarEventoMeta(PEDIDO, { META_PIXEL_ID: '1' })).toEqual({ enviado: false, motivo: 'apagado' })
    expect(await enviarEventoMeta(PEDIDO, { META_CAPI_TOKEN: 'x' })).toEqual({ enviado: false, motivo: 'apagado' })
    expect(f).not.toHaveBeenCalled()
  })

  it('arma el pedido a Graph con el email hasheado y el modo de prueba', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }))
    const r = await enviarEventoMeta({ ...PEDIDO, evento: 'Purchase', hito: 'pago', valor: 1500 }, { ...ENV, META_TEST_EVENT_CODE: 'TEST1' })
    expect(r).toEqual({ enviado: true })
    const [url, init] = f.mock.calls[0]
    expect(url).toBe('https://graph.facebook.com/v21.0/123456789/events')
    expect((init as RequestInit).method).toBe('POST')
    const cuerpo = JSON.parse((init as RequestInit).body as string)
    expect(cuerpo.test_event_code).toBe('TEST1')
    const e = cuerpo.data[0]
    expect(e).toMatchObject({ event_name: 'Purchase', action_source: 'website', event_id: 'pago-u1' })
    expect(e.user_data.em).toEqual([hashearEmail('docente.ficticia@example.com')])
    expect(e.custom_data).toEqual({ value: 1500, currency: 'ARS' })
    expect(JSON.stringify(cuerpo)).not.toContain('example.com')
  })

  it('sin test_event_code ni valor no los manda', () => {
    const c = cuerpoDelEvento(PEDIDO, 1_700_000_000_000) as { data: Record<string, unknown>[]; test_event_code?: string }
    expect(c.test_event_code).toBeUndefined()
    expect(c.data[0].custom_data).toBeUndefined()
    expect(c.data[0].event_time).toBe(1_700_000_000)
  })

  it('nunca tira y no deja el token ni el email en los logs', async () => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error(`boom ${ENV.META_CAPI_TOKEN} docente.ficticia@example.com`))
    expect(await enviarEventoMeta(PEDIDO, ENV)).toEqual({ enviado: false, motivo: 'error' })
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('no', { status: 400 }))
    expect(await enviarEventoMeta(PEDIDO, ENV)).toEqual({ enviado: false, motivo: 'error' })
    const log = JSON.stringify(aviso.mock.calls)
    expect(aviso).toHaveBeenCalledTimes(2)
    expect(log).not.toContain(ENV.META_CAPI_TOKEN)
    expect(log).not.toContain('example.com')
  })
})
