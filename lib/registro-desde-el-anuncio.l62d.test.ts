import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * L62 · La mitad del camino del anuncio que el e2e no puede recorrer (no hay Google ni email en el server de prueba): con la
 * cookie que deja /profes/a1, el primer ingreso escribe el hito «registro» con el ángulo, que es lo que lee el embudo.
 */
const h = vi.hoisted(() => ({
  config: null as null | { callbacks: { signIn: (p: unknown) => Promise<boolean> } },
  cookie: '',
  altas: [] as unknown[][],
  pendientes: [] as Promise<unknown>[],
}))
vi.mock('next-auth', () => ({
  default: (config: typeof h.config) => {
    h.config = config
    return { handlers: {}, signIn: vi.fn(), signOut: vi.fn(), auth: vi.fn() }
  },
  CredentialsSignin: class extends Error {},
}))
vi.mock('next-auth/providers/google', () => ({ default: () => ({}) }))
vi.mock('next-auth/providers/credentials', () => ({ default: () => ({}) }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: (n: string) => (n === 'maestria_origen' ? { value: h.cookie } : undefined) }) }))
vi.mock('next/server', () => ({ after: (tarea: () => Promise<unknown>) => h.pendientes.push(Promise.resolve().then(tarea)) }))
vi.mock('@/lib/ingreso-email-server', () => ({ resolverIdDeUsuario: async () => 'eqa-nueva', verificarCodigo: vi.fn() }))
vi.mock('@/lib/referidos-server', () => ({ registrarReferido: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/db', () => ({
  sql: async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = partes.join('?')
    if (texto.includes('INSERT INTO users')) return [{ nuevo: true }]
    if (texto.includes('INSERT INTO hitos_docente')) {
      h.altas.push([texto, ...valores])
      return [{ hito: 'registro' }]
    }
    if (texto.includes('information_schema')) return [{ tabla: 'hitos_docente', columna: true }]
    if (texto.includes('FROM users')) return [{ email: 'eqa@staging.invalid', role: null, is_guest: false, ejemplo: false }]
    return []
  },
}))

beforeEach(() => {
  h.altas.length = 0
})

describe('L62 · del anuncio al embudo', () => {
  it('la cookie de /profes/a1 queda en el hito «registro» de la cuenta nueva', async () => {
    h.cookie = 'meta||2027-01-11|meta|||a1'
    await import('@/auth')
    const entro = await h.config!.callbacks.signIn({ user: { email: 'eqa@staging.invalid' }, account: { provider: 'google', providerAccountId: 'g1', type: 'oidc' }, profile: { email_verified: true } })
    expect(entro).toBe(true)
    await Promise.all(h.pendientes)
    expect(h.altas).toHaveLength(1)
    const [texto, userId, hito, , canal, , utmSource, , , utmContent] = h.altas[0]
    expect(texto).toContain('utm_content')
    expect({ userId, hito, canal, utmSource, utmContent }).toEqual({ userId: 'eqa-nueva', hito: 'registro', canal: 'meta', utmSource: 'meta', utmContent: 'a1' })
  })
})
