// @vitest-environment jsdom
/** L66 · A quien ya practicó como invitado en este navegador se le dice qué pasa con eso al sumarse. Datos ficticios. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

const m = vi.hoisted(() => ({ getViewer: vi.fn(), sql: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/cursos-institucion-server', () => ({
  cursosDisponibles: async () => true,
  cursoDelLink: async () => ({ id: 4, nombre: 'Análisis I', docenteId: 'doc-1', docente: 'Ana Docente', institucion: 'Instituto Demo', programaId: 5, programa: 'Análisis' }),
  cursoAnteriorDe: async () => null,
  materiaEnElCurso: async () => null,
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer: m.getViewer }))
vi.mock('@/lib/portal-institucion-server', () => ({ leerPortal: async () => null, nombreDelPortal: async () => null }))
vi.mock('@/lib/app-de-meta-server', () => ({ ingresoEnAppDelPedido: async () => null }))
vi.mock('next/navigation', () => ({ notFound: vi.fn(), useRouter: () => ({ push: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null }) }))
vi.mock('@/hooks/use-refrescar-sesion', () => ({ useRefrescarSesion: () => async () => {} }))
vi.mock('@/hooks/use-entrar-con-google', () => ({ useEntrarConGoogle: () => ({ abriendo: false, sinRed: false, entrar: vi.fn() }) }))

import Pagina from './page'
import { CURSOS_INSTITUTO as T } from '@/lib/textos'

const pintar = async () => render(await Pagina({ params: Promise.resolve({ slug: 'demo', token: 'a'.repeat(43) }) }))
const frase = () => screen.queryByText(T.sumarse.practicaDeInvitado)

beforeEach(() => {
  m.getViewer.mockReset().mockResolvedValue({ id: 'guest_1', isGuest: true })
  m.sql.mockReset().mockResolvedValue([{ hay: true }])
})
afterEach(cleanup)

describe('el link del curso, sin cuenta', () => {
  it('con práctica de invitado, dice que puede pasar a su cuenta y que ante la duda se pregunta', async () => {
    await pintar()
    expect(frase()).toBeTruthy()
    expect(T.sumarse.practicaDeInvitado).toBe('Al sumarte, lo que practicaste en este navegador puede pasar a tu cuenta. Si tu nombre en Google es otro, primero te preguntamos.')
    expect(m.sql.mock.calls[0].slice(1)).toContain('guest_1')
  })

  it('un invitado que todavía no practicó, no la ve', async () => {
    m.sql.mockResolvedValue([{ hay: false }])
    await pintar()
    expect(frase()).toBeNull()
  })

  it('sin invitado no se lee nada', async () => {
    m.getViewer.mockResolvedValue(null)
    await pintar()
    expect(frase()).toBeNull()
    expect(m.sql).not.toHaveBeenCalled()
  })

  it('si la lectura falla, la pantalla sale igual y sin la frase', async () => {
    m.sql.mockRejectedValue(new Error('x'))
    await pintar()
    expect(screen.getByRole('button', { name: T.sumarse.entrar })).toBeTruthy()
    expect(frase()).toBeNull()
  })
})
