/**
 * POST /api/ingreso/codigo con la lógica de verdad (`pedirCodigo`): la base y `fetch` están mockeados, así que no se
 * manda ningún mail. Se prueba lo que ve quien llama y que fuera de producción real nada sale a un docente (LS287).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ entorno: 'production' as string, pedidosDelEmail: 1, pedidosDeLaIp: 1, pedidosDelDia: 1, sql: vi.fn(), huellaDeIp: [] as unknown[] }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))

import { POST } from './route'

const fetchMock = vi.fn()
const pedir = (cuerpo: unknown, headers: Record<string, string> = {}) =>
  POST(new Request('http://x', { method: 'POST', headers, body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) }))
const destinatarios = () => fetchMock.mock.calls.map((c) => (JSON.parse(c[1].body) as { to: string[] }).to[0])

beforeEach(() => {
  vi.clearAllMocks()
  m.entorno = 'production'
  m.pedidosDelEmail = m.pedidosDeLaIp = m.pedidosDelDia = 1
  m.huellaDeIp = []
  // Las filas de topes: el COUNT depende del identificador (ip:, pedido:, dia:) que se anotó justo antes.
  let ultimo = ''
  m.sql.mockImplementation(async (strings: TemplateStringsArray, ...valores: unknown[]) => {
    const t = strings.join('?')
    if (t.includes('deployment_env')) return [{ environment: m.entorno }]
    if (t.includes('INSERT INTO verification_tokens') && typeof valores[0] === 'string') {
      ultimo = valores[0]
      if (ultimo.startsWith('ip:')) m.huellaDeIp.push(ultimo)
    }
    if (t.includes('COUNT(*)')) {
      return [{ n: ultimo.startsWith('ip:') ? m.pedidosDeLaIp : ultimo.startsWith('pedido:') ? m.pedidosDelEmail : m.pedidosDelDia }]
    }
    return []
  })
  fetchMock.mockResolvedValue({ ok: true, status: 200 })
  vi.stubGlobal('fetch', fetchMock)
  vi.stubEnv('AUTH_RESEND_KEY', 're_prueba')
  vi.stubEnv('AUTH_EMAIL_FROM', 'MaestrIA <no-responder@example.com>')
  vi.stubEnv('AUTH_SECRET', 'secreto-de-prueba')
  vi.stubEnv('ADMIN_EMAILS', 'admin@example.com')
  vi.stubEnv('NODE_ENV', 'production')
  vi.stubEnv('VERCEL_ENV', 'production')
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('POST /api/ingreso/codigo · entrada', () => {
  it('sin Resend configurado: 404 no_disponible, sin tocar la base', async () => {
    vi.stubEnv('AUTH_RESEND_KEY', '')
    const r = await pedir({ email: 'a@example.com' })
    expect(r.status).toBe(404)
    expect(await r.json()).toEqual({ error: 'no_disponible' })
    expect(m.sql).not.toHaveBeenCalled()
  })

  it.each([
    ['sin email', {}],
    ['email que no es texto', { email: 42 }],
    ['sin arroba', { email: 'no-es-un-mail' }],
    ['más de 254 caracteres', { email: `${'a'.repeat(250)}@example.com` }],
    ['cuerpo que no es JSON', 'no-json'],
    ['cuerpo nulo', 'null'],
  ])('%s: 400 email_invalido y no se manda nada', async (_n, cuerpo) => {
    const r = await pedir(cuerpo)
    expect(r.status).toBe(400)
    expect(await r.json()).toEqual({ error: 'email_invalido' })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(m.sql).not.toHaveBeenCalled()
  })
})

describe('POST /api/ingreso/codigo · a quién se le manda', () => {
  it('producción real: el mail sale a la dirección pedida (normalizada), con 200 ok', async () => {
    const r = await pedir({ email: '  Docente@Example.COM ' })
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ ok: true })
    expect(destinatarios()).toEqual(['docente@example.com'])
  })

  it('el cuerpo del mail lleva solo el código de 6 dígitos y nunca se devuelve en la respuesta', async () => {
    const r = await pedir({ email: 'docente@example.com' })
    expect(JSON.stringify(await r.json())).not.toMatch(/\d{6}/)
    const { text, html, subject } = JSON.parse(fetchMock.mock.calls[0][1].body) as { text: string; html: string; subject: string }
    expect(text).toMatch(/\b\d{6}\b/)
    expect(html).toMatch(/\b\d{6}\b/)
    expect(subject).not.toMatch(/\d{6}/)
  })

  it('fuera de producción real (staging) no sale a un docente, pero responde igual (no revela nada)', async () => {
    m.entorno = 'staging'
    const r = await pedir({ email: 'docente@example.com' })
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ ok: true })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('un preview de Vercel con la base de producción tampoco manda a un docente', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview')
    expect((await pedir({ email: 'docente@example.com' })).status).toBe(200)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('desarrollo: solo a ADMIN_EMAILS y a delivered@resend.dev', async () => {
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('VERCEL_ENV', '')
    await pedir({ email: 'docente@example.com' })
    await pedir({ email: 'admin@example.com' })
    await pedir({ email: 'delivered@resend.dev' })
    expect(destinatarios()).toEqual(['admin@example.com', 'delivered@resend.dev'])
  })
})

describe('POST /api/ingreso/codigo · topes', () => {
  it.each([
    ['por dirección (5 por hora)', 'pedidosDelEmail', 6],
    ['por IP (20 por hora)', 'pedidosDeLaIp', 21],
    ['global del día (300)', 'pedidosDelDia', 301],
  ] as const)('el tope %s corta con 429 limite y no manda nada', async (_n, cual, cuenta) => {
    m[cual] = cuenta
    const r = await pedir({ email: 'docente@example.com' }, { 'x-forwarded-for': '1.2.3.4' })
    expect(r.status).toBe(429)
    expect(await r.json()).toEqual({ error: 'limite' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('justo en el tope todavía pasa', async () => {
    m.pedidosDelEmail = 5
    m.pedidosDeLaIp = 20
    expect((await pedir({ email: 'docente@example.com' })).status).toBe(200)
  })

  it('la IP se guarda solo como hash (nunca en claro) y se prefiere x-real-ip a x-forwarded-for', async () => {
    await pedir({ email: 'a@example.com' }, { 'x-forwarded-for': '6.6.6.6', 'x-real-ip': '9.9.9.9' })
    await pedir({ email: 'a@example.com' }, { 'x-forwarded-for': '1.1.1.1', 'x-real-ip': '9.9.9.9' })
    expect(m.huellaDeIp).toHaveLength(2)
    expect(m.huellaDeIp[0]).toBe(m.huellaDeIp[1])
    for (const h of m.huellaDeIp as string[]) expect(h).not.toMatch(/\d+\.\d+\.\d+\.\d+/)
  })
})

describe('POST /api/ingreso/codigo · si Resend falla', () => {
  it('Resend responde con error: 502 no_se_pudo_enviar', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500 })
    const r = await pedir({ email: 'docente@example.com' })
    expect(r.status).toBe(502)
    expect(await r.json()).toEqual({ error: 'no_se_pudo_enviar' })
  })

  it('Resend no contesta (excepción de red): 502, sin filtrar el mensaje', async () => {
    fetchMock.mockRejectedValue(new Error('getaddrinfo ENOTFOUND api.resend.com'))
    const r = await pedir({ email: 'docente@example.com' })
    expect(r.status).toBe(502)
    expect(JSON.stringify(await r.json())).not.toContain('ENOTFOUND')
  })
})
