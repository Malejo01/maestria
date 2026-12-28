import { describe, expect, it, vi } from 'vitest'

/** EQE2.2 (G3) · Entrar con Google no pisa el nombre que la persona eligió, y la sesión lo toma de la base. */
const m = vi.hoisted(() => ({ consultas: [] as string[], config: null as null | { callbacks: Record<string, (a: unknown) => Promise<unknown>> } }))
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
const volver = vi.hoisted(() => vi.fn(async () => {}))
vi.mock('@/lib/consumo-de-cuentas-borradas-server', () => ({ recuperarConsumoAlVolver: volver }))
vi.mock('@/lib/db', () => ({
  sql: async (partes: TemplateStringsArray) => {
    const texto = partes.join('?').replace(/\s+/g, ' ')
    m.consultas.push(texto)
    return texto.includes('SELECT name, role') ? [{ name: 'Nombre elegido', role: 'ALUMNO', is_onboarded: true }] : []
  },
}))

describe('auth.ts · el nombre', () => {
  it('al entrar, el que ya está en la base gana si no es vacío', async () => {
    await import('@/auth')
    await m.config!.callbacks.signIn({ user: { email: 'a@x.com', name: 'De Google' }, account: { provider: 'google', providerAccountId: 'u1', type: 'oidc' }, profile: { email_verified: true } })
    expect(m.consultas.find((t) => t.includes('INSERT INTO users'))).toContain("name = COALESCE(NULLIF(TRIM(users.name), ''), EXCLUDED.name, users.name)")
  })

  it('EQE4 · cada ingreso recupera el consumo de una cuenta borrada, no solo el alta (si esa vez falló, se repara)', async () => {
    volver.mockClear()
    await import('@/auth')
    await m.config!.callbacks.signIn({ user: { email: 'a@x.com' }, account: { provider: 'google', providerAccountId: 'u1', type: 'oidc' }, profile: { email_verified: true } })
    expect(volver).toHaveBeenCalledWith('u1', 'a@x.com')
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
