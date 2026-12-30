import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** EQE2.2 (G3) · Entrar con Google no pisa el nombre que la persona eligió, y la sesión lo toma de la base. */
const m = vi.hoisted(() => ({ caida: false, consultas: [] as string[], config: null as null | { callbacks: Record<string, (a: unknown) => Promise<unknown>> } }))
vi.mock('next-auth', () => ({
  default: (config: typeof m.config) => {
    m.config = config
    return { handlers: {}, signIn: vi.fn(), signOut: vi.fn(), auth: vi.fn() }
  },
  CredentialsSignin: class extends Error {},
}))
vi.mock('next-auth/providers/google', () => ({ default: () => ({}) }))
vi.mock('next-auth/providers/credentials', () => ({ default: () => ({}) }))
vi.mock('@/lib/ingreso-email-server', () => ({ resolverIdDeUsuario: vi.fn(async () => 'u1'), verificarCodigo: vi.fn() }))
vi.mock('@/lib/db', () => ({
  sql: async (partes: TemplateStringsArray) => {
    const texto = partes.join('?').replace(/\s+/g, ' ')
    m.consultas.push(texto)
    if (m.caida) throw new Error('HTTP status 402')
    return texto.includes('SELECT name, role') ? [{ name: 'Nombre elegido', role: 'ALUMNO', is_onboarded: true }] : []
  },
}))

describe('auth.ts · el nombre', () => {
  it('al entrar, el que ya está en la base gana si no es vacío', async () => {
    await import('@/auth')
    await m.config!.callbacks.signIn({ user: { email: 'a@x.com', name: 'De Google' }, account: { provider: 'google', providerAccountId: 'u1', type: 'oidc' }, profile: { email_verified: true } })
    expect(m.consultas.find((t) => t.includes('INSERT INTO users'))).toContain("name = COALESCE(NULLIF(TRIM(users.name), ''), EXCLUDED.name, users.name)")
  })

  it.each([
    ['al entrar', { account: { providerAccountId: 'u1' }, user: { email: 'a@x.com' } }],
    ['al refrescar la sesión', { trigger: 'update' }],
  ])('%s, el token toma el nombre de la base', async (_cuando, extra) => {
    await import('@/auth')
    const token = await m.config!.callbacks.jwt({ token: { id: 'u1', name: 'De Google', email: 'a@x.com' }, ...extra })
    expect(token).toMatchObject({ name: 'Nombre elegido' })
  })
})

/** El 30/12 Neon cortó la base por la cuota: esto es lo que veía quien entraba o ya estaba adentro. */
describe('auth.ts · la base no responde', () => {
  beforeEach(() => {
    m.caida = true
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => {
    m.caida = false
    vi.restoreAllMocks()
  })

  it('al entrar, el problema es del servicio y no de su cuenta', async () => {
    await import('@/auth')
    const r = await m.config!.callbacks.signIn({ user: { email: 'a@x.com', name: 'A' }, account: { provider: 'google', providerAccountId: 'u1', type: 'oidc' }, profile: { email_verified: true } })
    expect(r).toBe('/sign-in?error=Configuration')
  })

  it('un Google sin email verificado sigue sin poder entrar', async () => {
    await import('@/auth')
    expect(await m.config!.callbacks.signIn({ user: { email: 'a@x.com' }, account: { provider: 'google', providerAccountId: 'u1', type: 'oidc' }, profile: { email_verified: false } })).toBe(false)
  })

  it('al refrescar la sesión no lanza (Auth.js borraría la cookie) y conserva el rol', async () => {
    await import('@/auth')
    const antes = { id: 'u1', name: 'Ana', role: 'DOCENTE', isOnboarded: true }
    expect(await m.config!.callbacks.jwt({ token: { ...antes }, trigger: 'update' })).toEqual(antes)
  })
})
