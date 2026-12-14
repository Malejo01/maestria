/**
 * LS263 · `getAdminViewer` es lo único que protege /admin/programas y /api/admin/programas: se verifica en el servidor,
 * contra `ADMIN_EMAILS`, y ni el rol DOCENTE ni una cuenta cualquiera ni un invitado alcanzan.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { authMock, cookieGet, verifyGuestToken, sqlMock } = vi.hoisted(() => ({
  authMock: vi.fn(),
  cookieGet: vi.fn(),
  verifyGuestToken: vi.fn(),
  sqlMock: vi.fn(),
}))
vi.mock('@/auth', () => ({ auth: authMock }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: cookieGet }) }))
vi.mock('@/lib/guest-session', () => ({ GUEST_COOKIE_NAME: 'invitado', verifyGuestToken }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))

import { getAdminViewer } from './auth-session'

const ADMIN_ORIGINAL = process.env.ADMIN_EMAILS
const sesion = (email: string | null, role: string | null = 'DOCENTE') => ({ user: { id: 'u1', name: 'Persona', email, role } })

beforeEach(() => {
  vi.clearAllMocks()
  process.env.ADMIN_EMAILS = 'admin@ejemplo.test, otra@ejemplo.test'
  authMock.mockResolvedValue(null)
  cookieGet.mockReturnValue(undefined)
  verifyGuestToken.mockResolvedValue(null)
})
afterEach(() => {
  if (ADMIN_ORIGINAL === undefined) delete process.env.ADMIN_EMAILS
  else process.env.ADMIN_EMAILS = ADMIN_ORIGINAL
})

describe('getAdminViewer (LS263)', () => {
  it('sin sesión: null', async () => {
    expect(await getAdminViewer()).toBeNull()
  })

  it('una cuenta que no está en ADMIN_EMAILS es null, aunque sea docente', async () => {
    authMock.mockResolvedValue(sesion('docente@ejemplo.test', 'DOCENTE'))
    expect(await getAdminViewer()).toBeNull()
  })

  it('una cuenta con un email parecido al de un admin tampoco pasa', async () => {
    authMock.mockResolvedValue(sesion('admin@ejemplo.test.otro.com'))
    expect(await getAdminViewer()).toBeNull()
    authMock.mockResolvedValue(sesion('xadmin@ejemplo.test'))
    expect(await getAdminViewer()).toBeNull()
  })

  it('una cuenta sin email es null', async () => {
    authMock.mockResolvedValue(sesion(null))
    expect(await getAdminViewer()).toBeNull()
  })

  it('un invitado (sin cuenta ni email) es null', async () => {
    cookieGet.mockReturnValue({ value: 'firmado' })
    verifyGuestToken.mockResolvedValue('g1')
    sqlMock.mockResolvedValue([{ id: 'g1', name: 'Invitada', claimed_by_user_id: null }])
    expect(await getAdminViewer()).toBeNull()
  })

  it('con ADMIN_EMAILS vacía o sin definir, nadie es admin', async () => {
    authMock.mockResolvedValue(sesion('admin@ejemplo.test'))
    process.env.ADMIN_EMAILS = ''
    expect(await getAdminViewer()).toBeNull()
    delete process.env.ADMIN_EMAILS
    expect(await getAdminViewer()).toBeNull()
  })

  it('el email de la allowlist pasa, sin importar mayúsculas ni espacios, y no hace falta ningún rol', async () => {
    authMock.mockResolvedValue(sesion('  Admin@Ejemplo.TEST ', 'ALUMNO'))
    expect(await getAdminViewer()).toMatchObject({ id: 'u1', isGuest: false })
  })
})
