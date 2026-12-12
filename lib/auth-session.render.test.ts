/**
 * LS423 · `getSession`, `getViewer` y `getTeacherViewer` van envueltos en `React.cache()`: en un mismo render del servidor
 * (layout + página + `generateMetadata`) comparten una sola lectura; entre pedidos no comparten nada.
 *
 * Con la versión de React de las pruebas `cache` no memoriza (solo lo hace dentro de un render de servidor de Next), así que acá
 * se la reemplaza por una que sí, con un «render» que se puede reiniciar: el de Next guarda el caché en el pedido
 * (`request.cache`, ver `node_modules/react-server-dom-webpack/…/server.node.development.js`, `DefaultAsyncDispatcher`) y fuera de un
 * render (route handlers) crea uno nuevo en cada llamada.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { authMock, cookieGet, verifyGuestToken, sqlMock, render } = vi.hoisted(() => {
  const memos = new Set<{ limpiar: () => void }>()
  return {
    authMock: vi.fn(),
    cookieGet: vi.fn(),
    verifyGuestToken: vi.fn(),
    sqlMock: vi.fn(),
    render: {
      /** Empieza un pedido nuevo: se olvida todo lo memorizado. */
      nuevo: () => memos.forEach((m) => m.limpiar()),
      registrar: (m: { limpiar: () => void }) => memos.add(m),
    },
  }
})
vi.mock('react', async (original) => {
  const real = (await original()) as Record<string, unknown>
  return {
    ...real,
    cache: <T extends () => Promise<unknown>>(fn: T): T => {
      let memo: Promise<unknown> | null = null
      render.registrar({ limpiar: () => (memo = null) })
      return (() => (memo ??= fn())) as T
    },
  }
})
vi.mock('@/auth', () => ({ auth: authMock }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: cookieGet }) }))
vi.mock('@/lib/guest-session', () => ({ GUEST_COOKIE_NAME: 'invitado', verifyGuestToken }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))

import { getSession, getTeacherViewer, getViewer } from './auth-session'

const cuenta = (role: string | null) => ({ user: { id: 'u1', name: 'Persona', email: 'p@ejemplo.test', role } })

beforeEach(() => {
  vi.clearAllMocks()
  render.nuevo()
  authMock.mockResolvedValue(null)
  cookieGet.mockReturnValue('token')
  verifyGuestToken.mockResolvedValue('g1')
  sqlMock.mockResolvedValue([{ id: 'g1', name: 'Invi', claimed_by_user_id: null }])
})

describe('un mismo render (layout + página)', () => {
  it('invitado: layout y página llaman a getViewer y hay una sola consulta a users (antes, dos)', async () => {
    const [deLayout, dePagina] = [await getViewer(), await getViewer()]
    expect(deLayout).toEqual(dePagina)
    expect(deLayout?.isGuest).toBe(true)
    expect(sqlMock).toHaveBeenCalledTimes(1)
  })

  it('el layout pide getSession y getViewer: auth() se lee una sola vez (antes, dos)', async () => {
    authMock.mockResolvedValue(cuenta('DOCENTE'))
    await getSession()
    await getViewer()
    await getViewer()
    expect(authMock).toHaveBeenCalledTimes(1)
  })

  it('docente: getViewer del layout y getTeacherViewer de la página leen el rol una sola vez', async () => {
    authMock.mockResolvedValue(cuenta('ALUMNO'))
    sqlMock.mockResolvedValue([{ role: 'DOCENTE' }])
    await getViewer()
    const docente = await getTeacherViewer()
    await getTeacherViewer()
    expect(docente?.role).toBe('DOCENTE')
    expect(sqlMock).toHaveBeenCalledTimes(1)
    expect(authMock).toHaveBeenCalledTimes(1)
  })

  it('sin sesión ni invitado: null, sin consultas', async () => {
    cookieGet.mockReturnValue(undefined)
    verifyGuestToken.mockResolvedValue(null)
    expect(await getViewer()).toBeNull()
    expect(await getTeacherViewer()).toBeNull()
    expect(sqlMock).not.toHaveBeenCalled()
  })
})

describe('entre pedidos no se comparte nada', () => {
  it('un cambio de rol entre dos pedidos se ve: getTeacherViewer relee la base en cada pedido', async () => {
    authMock.mockResolvedValue(cuenta('ALUMNO'))
    sqlMock.mockResolvedValueOnce([{ role: 'ALUMNO' }])
    expect(await getTeacherViewer()).toBeNull()
    render.nuevo()
    sqlMock.mockResolvedValueOnce([{ role: 'DOCENTE' }])
    expect((await getTeacherViewer())?.role).toBe('DOCENTE')
    expect(sqlMock).toHaveBeenCalledTimes(2)
  })

  it('un invitado reclamado por una cuenta deja de serlo en el pedido siguiente', async () => {
    expect((await getViewer())?.isGuest).toBe(true)
    render.nuevo()
    sqlMock.mockResolvedValueOnce([{ id: 'g1', name: 'Invi', claimed_by_user_id: 'u9' }])
    expect(await getViewer()).toBeNull()
  })

  it('el cierre de sesión entre pedidos se ve', async () => {
    authMock.mockResolvedValue(cuenta('DOCENTE'))
    expect((await getViewer())?.id).toBe('u1')
    render.nuevo()
    authMock.mockResolvedValue(null)
    cookieGet.mockReturnValue(undefined)
    verifyGuestToken.mockResolvedValue(null)
    expect(await getViewer()).toBeNull()
  })
})
