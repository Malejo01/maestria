import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L32-b (C471) · Un pago aprobado sin persona no se acreditó: /admin/planes no puede decir «Acreditado». */
const m = vi.hoisted(() => ({ sql: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: vi.fn(async () => ({ id: 'admin' })) }))
vi.mock('@/lib/garantia-server', () => ({ candidatosALaGarantia: vi.fn(async () => []) }))
vi.mock('@/lib/planes-server', () => ({ listarDocentesConPlan: vi.fn(async () => []) }))
vi.mock('@/components/admin/acreditar-plan', () => ({ AcreditarPlan: () => null }))
vi.mock('@/components/admin/marcar-fundadora', () => ({ MarcarFundadora: () => null }))

import PlanesAdminPage from './page'
import { PAGAR } from '@/lib/textos'

const pago = { id: 41, monto: 10000, estado: 'aprobado', codigo: null, creado_el: '2026-12-28T10:00:00Z', acreditado_el: '2026-12-28T10:00:00Z' }
const dibujar = async () => renderToStaticMarkup(await PlanesAdminPage({}))

beforeEach(() => vi.clearAllMocks())

describe('L32-b · el estado de un pago sin persona', () => {
  it('dice que no se acreditó y que hay que devolverlo, sin «Acreditado» ni el color de logrado', async () => {
    m.sql.mockResolvedValue([{ ...pago, docente: null, detalle: { sin_persona: true } }])
    const html = await dibujar()
    expect(PAGAR.admin.sinAcreditar).toBe('Sin acreditar · hay que devolverlo')
    expect(html).toContain(PAGAR.admin.sinAcreditar)
    expect(html).not.toContain(PAGAR.admin.estado.aprobado)
    expect(html).not.toContain('text-logrado')
  })

  it('un pago acreditado sigue igual, también si la cuenta se borró después', async () => {
    m.sql.mockResolvedValue([{ ...pago, docente: null, detalle: {} }])
    const html = await dibujar()
    expect(html).toContain(PAGAR.admin.cuentaBorrada)
    expect(html).toContain(`<span class="text-logrado">${PAGAR.admin.estado.aprobado}</span>`)
    expect(html).not.toContain('Sin acreditar')
  })
})

describe('L32-c · un pago sin persona ya devuelto', () => {
  it('dice «Devuelto», sin pedir que se devuelva y sin el color de flojo', async () => {
    m.sql.mockResolvedValue([{ ...pago, docente: null, detalle: { sin_persona: true, devuelto: true } }])
    const html = await dibujar()
    expect(PAGAR.admin.devuelto).toBe('Devuelto')
    expect(html).toContain(`<span class="text-texto-suave">${PAGAR.admin.devuelto}</span>`)
    expect(html).not.toContain(PAGAR.admin.sinAcreditar)
    expect(html).not.toContain(PAGAR.admin.estado.aprobado)
  })
})
