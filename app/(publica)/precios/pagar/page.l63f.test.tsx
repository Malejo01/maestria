// @vitest-environment jsdom
/** L63 (ux83) · /precios/pagar sin sesión: sin forma de pagar no se pide el ingreso, y la frase de ingreso va una sola vez. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import PagarPage from './page'
import { PAGAR as T } from '@/lib/textos'

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => null), getViewer: vi.fn(async () => null) }))
vi.mock('@/lib/referidos-server', () => ({ codigoSugerido: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/components/pagos/resumen-de-pago', () => ({ ResumenDePago: () => null }))

const pagina = async (q: Record<string, string>) => render(await PagarPage({ searchParams: Promise.resolve(q) }))
const PARTICULAR = { plan: 'particular', forma: 'mensual', cantidad: '1' }
const PASE = { plan: 'pase_alumno', forma: 'pase', cantidad: '1', materia: '3' }
const sinSesion = () => screen.queryAllByText(T.entrar)

beforeEach(() => {
  vi.stubEnv('MERCADOPAGO_ACCESS_TOKEN', '')
  vi.stubEnv('MAESTRIA_WHATSAPP_CONTACTO', '')
  vi.stubEnv('MAESTRIA_LINK_MENSUAL_1', '')
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

describe('sin sesión', () => {
  it.each([['particular', PARTICULAR], ['pase', PASE]])('sin forma de pagar (%s): se dice y se vuelve a precios, sin ingreso', async (_n, q) => {
    await pagina(q)
    expect(screen.getByText(T.todaviaNoSePuede)).toBeTruthy()
    expect(screen.getByRole('link', { name: T.gracias.volverAPrecios }).getAttribute('href')).toBe('/precios')
    expect(sinSesion()).toHaveLength(0)
  })
  it('con forma de pagar, la frase de ingreso va una sola vez y en el enlace', async () => {
    vi.stubEnv('MAESTRIA_WHATSAPP_CONTACTO', '5491100000000')
    await pagina(PARTICULAR)
    expect(sinSesion()).toHaveLength(1)
    expect(screen.getByRole('link', { name: T.entrar }).getAttribute('href')).toContain('/sign-in?rol=docente')
    expect(screen.queryByText(T.todaviaNoSePuede)).toBeNull()
  })
  it('el pase con un código en el link sí pide el ingreso: un código puede regalarlo', async () => {
    await pagina({ ...PASE, codigo: 'EQA-100' })
    expect(sinSesion()).toHaveLength(1)
    expect(screen.queryByText(T.todaviaNoSePuede)).toBeNull()
  })
})
