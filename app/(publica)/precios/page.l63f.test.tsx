// @vitest-environment jsdom
/** L63 (ux83) · /precios sin sesión y con precios a medias. Montos ficticios. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import PreciosPage from './page'
import { OFERTA_PARTICULAR as O, PRECIOS as T } from '@/lib/textos'

vi.mock('@/lib/auth-session', () => ({ getViewer: vi.fn(async () => null) }))
vi.mock('@/lib/planes-server', () => ({ resumenDelPlan: vi.fn() }))

const pagina = async () => render(await PreciosPage({ searchParams: Promise.resolve({ camino: 'aula' }) }))

beforeEach(() => {
  vi.stubEnv('MERCADOPAGO_ACCESS_TOKEN', '')
  vi.stubEnv('MAESTRIA_WHATSAPP_CONTACTO', '')
  vi.stubEnv('MAESTRIA_PRECIO_MENSUAL_BLOQUE', '20000')
  vi.stubEnv('MAESTRIA_PRECIO_AULA_CURSO', '6000')
  vi.stubEnv('MAESTRIA_PRECIO_PASE_BLOQUE', '')
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

describe('sin sesión y sin forma de pagar', () => {
  it('el Particular y el Aula lo dicen igual', async () => {
    await pagina()
    for (const nombre of [/Plan Particular/, /Plan Aula/]) {
      expect(within(screen.getByRole('region', { name: nombre })).getByText(O.sinCobro)).toBeTruthy()
    }
  })
})

describe('sin precio de pase ni del tope', () => {
  it('no hay tarjeta de temporada, columna del pase ni fila del tope', async () => {
    const { container } = await pagina()
    expect(screen.queryByText(T.paseTemporada)).toBeNull()
    expect(screen.queryByText(T.pase)).toBeNull()
    expect(screen.queryByText(T.nombreNivel(5))).toBeNull()
    expect(screen.queryAllByText(T.nombreNivel(4)).length).toBeGreaterThan(0)
    expect(container.querySelector('[data-todos-los-bloques]')!.textContent).not.toContain('—')
  })
  it('las notas se muestran siempre: la del mes que corre desde el pago vale para el plan mensual', async () => {
    await pagina()
    expect(screen.getByText(T.notas(2, 5)[0])).toBeTruthy()
  })
  it('con precio de pase, vuelven la tarjeta y la columna', async () => {
    vi.stubEnv('MAESTRIA_PRECIO_PASE_BLOQUE', '50000')
    await pagina()
    expect(screen.getByText(T.paseTemporada)).toBeTruthy()
    expect(screen.getAllByText(T.pase).length).toBeGreaterThan(0)
  })
})
