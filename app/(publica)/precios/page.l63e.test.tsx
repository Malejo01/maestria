// @vitest-environment jsdom
/** L63 (ux77) · /precios: el plan de la modalidad curso, sin precios cargados y la columna centrada. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import PreciosPage from './page'

const { getViewer, resumenDelPlan } = vi.hoisted(() => ({ getViewer: vi.fn(), resumenDelPlan: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer }))
vi.mock('@/lib/planes-server', () => ({ resumenDelPlan }))

const pagina = async (q: Record<string, string> = {}) => render(await PreciosPage({ searchParams: Promise.resolve(q) }))
const docente = (plan: Record<string, unknown>) => {
  getViewer.mockResolvedValue({ id: 'd', role: 'DOCENTE', isGuest: false, email: 'd@x' })
  resumenDelPlan.mockResolvedValue(plan)
}
const precios = (valor: boolean) => {
  for (const [clave, monto] of Object.entries({ MAESTRIA_PRECIO_MENSUAL_BLOQUE: '20000', MAESTRIA_PRECIO_PASE_BLOQUE: '50000', MAESTRIA_PRECIO_AULA_CURSO: '6000', MAESTRIA_PRECIO_AULA_CURSO_ADICIONAL: '4500' })) vi.stubEnv(clave, valor ? monto : '')
}
const particular = () => screen.getByRole('region', { name: /Plan Particular/ })
const aula = () => screen.queryByRole('region', { name: /Plan Aula/ })
const antes = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

beforeEach(() => {
  precios(true)
  getViewer.mockResolvedValue(null)
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

describe('1 · con modalidad curso, el plan es Aula', () => {
  it.each(['gratis', 'vencido', 'prueba'])('en %s: Aula abierto, primero y con «Tu plan»; Particular sin marca', async (estado) => {
    docente({ estado, tipo: 'particular', modalidad: 'curso' })
    await pagina()
    expect(within(aula()!).getByText('Tu plan')).toBeTruthy()
    expect(antes(aula()!, particular())).toBe(true)
    expect(within(particular()).queryByText('Tu plan')).toBeNull()
    expect(screen.getAllByRole('region', { name: /Plan Aula/ })).toHaveLength(1)
  })
  it('si paga otro plan, se respeta el real', async () => {
    docente({ estado: 'activo', tipo: 'particular', modalidad: 'curso' })
    await pagina()
    expect(within(particular()).getByText('Tu plan')).toBeTruthy()
    expect(aula()).toBeNull()
  })
  it.each([['particular'], [null]])('con modalidad %s queda como antes', async (modalidad) => {
    docente({ estado: 'gratis', tipo: 'particular', modalidad })
    await pagina()
    expect(within(particular()).getByText('Tu plan')).toBeTruthy()
    expect(aula()).toBeNull()
  })
  it('pidiendo ?camino=particular, también', async () => {
    docente({ estado: 'gratis', tipo: 'particular', modalidad: 'curso' })
    await pagina({ camino: 'particular' })
    expect(within(particular()).getByText('Tu plan')).toBeTruthy()
  })
})

describe('2 · sin precio cargado', () => {
  it('no hay tabla de rayas, ni garantía, ni «— por mes», ni la comparación', async () => {
    precios(false)
    const { container } = await pagina({ camino: 'aula' })
    expect(container.querySelector('[data-todos-los-bloques]')).toBeNull()
    expect(container.querySelector('[data-garantia]')).toBeNull()
    expect(container.textContent).not.toContain('—')
    expect(within(aula()!).queryByText('por mes')).toBeNull()
    expect(screen.queryByText('Cada curso adicional')).toBeNull()
    expect(screen.queryByText(/¿Por qué un curso sale menos/)).toBeNull()
    expect(container.querySelector('[data-marzo]')).toBeTruthy()
  })
  it('con precio, como hoy', async () => {
    const { container } = await pagina({ camino: 'aula' })
    expect(container.querySelector('[data-todos-los-bloques]')).toBeTruthy()
    expect(container.querySelector('[data-garantia]')).toBeTruthy()
    expect(screen.getByText('Cada curso adicional')).toBeTruthy()
    expect(screen.getByText(/¿Por qué un curso sale menos/)).toBeTruthy()
  })
})

describe('2b · con WhatsApp y sin precio mensual', () => {
  it('la docente tiene cómo escribirnos', async () => {
    precios(false)
    vi.stubEnv('MAESTRIA_WHATSAPP_CONTACTO', '5491100000000')
    docente({ estado: 'gratis', tipo: 'particular', modalidad: null })
    await pagina()
    expect(within(particular()).getByRole('link', { name: /Escribinos para pasar a pago/ }).getAttribute('href')).toContain('wa.me')
  })
  it('sin WhatsApp, se dice que todavía no se puede', async () => {
    precios(false)
    vi.stubEnv('MAESTRIA_WHATSAPP_CONTACTO', '')
    docente({ estado: 'gratis', tipo: 'particular', modalidad: null })
    await pagina()
    expect(within(particular()).getByText(/Todavía no se puede pagar desde acá/)).toBeTruthy()
  })
})

describe('2c · sin ninguna forma de pagar', () => {
  it('el Aula lo dice igual que el Particular, sin botón', async () => {
    vi.stubEnv('MERCADOPAGO_ACCESS_TOKEN', '')
    vi.stubEnv('MAESTRIA_WHATSAPP_CONTACTO', '')
    await pagina({ camino: 'aula' })
    expect(within(aula()!).getByText(/Todavía no se puede pagar desde acá/)).toBeTruthy()
    expect(aula()!.querySelector('a[href^="/precios/pagar"]')).toBeNull()
  })
  it('con WhatsApp va el botón y no el aviso', async () => {
    vi.stubEnv('MERCADOPAGO_ACCESS_TOKEN', '')
    vi.stubEnv('MAESTRIA_WHATSAPP_CONTACTO', '5491100000000')
    await pagina({ camino: 'aula' })
    expect(aula()!.querySelector('a[href^="/precios/pagar"]')).toBeTruthy()
    expect(within(aula()!).queryByText(/Todavía no se puede pagar/)).toBeNull()
  })
})

describe('4 · a lo ancho, con sesión', () => {
  it('la columna va centrada', async () => {
    const { container } = await pagina()
    expect((container.firstElementChild as HTMLElement).className.split(' ')).toContain('mx-auto')
  })
})
