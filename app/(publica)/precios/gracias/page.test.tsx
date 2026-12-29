// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { PAGAR as T } from '@/lib/textos'

/**
 * BQ2 · Lo que ve la persona al volver de Mercado Pago: el estado sale de la tabla `pagos` (lo escribe el webhook), nunca de la
 * URL. Rechazado dice que no se pudo y ofrece probar de nuevo; pendiente dice que se acredita solo; un pago ajeno o inexistente
 * no se muestra. La página se llama como función (es un Server Component) con la lectura del pago simulada.
 */
const { getViewer, leerPago } = vi.hoisted(() => ({ getViewer: vi.fn(), leerPago: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer }))
vi.mock('@/lib/pagos-server', () => ({ leerPago }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

import GraciasPage from './page'

const pago = (extra: Record<string, unknown> = {}) => ({
  id: 41,
  estado: 'aprobado',
  descripcion: 'Plan Particular · 1 bloque · mes',
  monto: 10000,
  acreditadoEl: null,
  plan: 'particular',
  materia: null,
  ...extra,
})

async function ver(query: Record<string, string>) {
  render(await GraciasPage({ searchParams: Promise.resolve(query) }))
}
const estadoVisible = () => document.querySelector('[data-estado-del-pago]')?.getAttribute('data-estado-del-pago')

beforeEach(() => {
  vi.clearAllMocks()
  getViewer.mockResolvedValue({ id: 'silvana' })
})
afterEach(cleanup)

describe('BQ2 · /precios/gracias según el estado del pago', () => {
  it('rechazado: dice que no se pudo, explica y ofrece volver a Precios', async () => {
    leerPago.mockResolvedValue(pago({ estado: 'rechazado' }))
    await ver({ pago: '41', estado: 'aprobado' }) // la URL miente: no se usa
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(T.gracias.rechazado)
    expect(screen.getByText(T.gracias.rechazadoDetalle)).toBeTruthy()
    expect(screen.queryByText(T.gracias.aprobado)).toBeNull()
    expect(screen.getByRole('link', { name: T.gracias.volverAPrecios }).getAttribute('href')).toBe('/precios')
    expect(estadoVisible()).toBe('rechazado')
  })

  it('pendiente: dice que está en proceso y que se acredita solo', async () => {
    leerPago.mockResolvedValue(pago({ estado: 'pendiente' }))
    await ver({ pago: '41', estado: 'aprobado' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(T.gracias.pendiente)
    expect(screen.getByText(T.gracias.pendienteDetalle)).toBeTruthy()
    expect(screen.queryByText(T.gracias.aprobado)).toBeNull()
    expect(estadoVisible()).toBe('pendiente')
  })

  it('L40-b · pendiente de más de 7 días: dice que venció, sin prometer que se acredita solo, y ofrece volver a Precios', async () => {
    leerPago.mockResolvedValue(pago({ estado: 'pendiente', vencido: true }))
    await ver({ pago: '41' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(T.gracias.vencido)
    expect(screen.getByText(T.gracias.vencidoDetalle)).toBeTruthy()
    expect(screen.queryByText(T.gracias.pendienteDetalle)).toBeNull()
    expect(screen.getByRole('link', { name: T.gracias.volverAPrecios })).toBeTruthy()
    expect(estadoVisible()).toBe('vencido')
  })

  it('cancelado (reembolsado o contracargo) dice que se canceló, no que se acreditó', async () => {
    leerPago.mockResolvedValue(pago({ estado: 'cancelado' }))
    await ver({ pago: '41' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(T.gracias.cancelado)
  })

  it('aprobado: dice que se acreditó, con la descripción y el monto, y sin ofrecer volver a Precios', async () => {
    leerPago.mockResolvedValue(pago())
    await ver({ pago: '41' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(T.gracias.aprobado)
    expect(screen.getByText(T.gracias.aprobadoDetalle)).toBeTruthy()
    expect(document.body.textContent).toContain('Plan Particular · 1 bloque · mes')
    expect(screen.queryByRole('link', { name: T.gracias.volverAPrecios })).toBeNull()
    expect(screen.getByRole('link', { name: T.gracias.volverAlPanel }).getAttribute('href')).toBe('/teacher')
  })

  it('pase de alumno aprobado: vuelve a SU materia', async () => {
    leerPago.mockResolvedValue(pago({ plan: 'pase_alumno', materia: 57 }))
    await ver({ pago: '41' })
    expect(screen.getByText(T.gracias.aprobadoPase)).toBeTruthy()
    expect(screen.getByRole('link', { name: T.gracias.volverAMiMateria }).getAttribute('href')).toBe('/autodidacta/57')
  })

  it('pase de alumno rechazado: no se acredita nada y puede volver a su materia sin que le digan que ya está', async () => {
    leerPago.mockResolvedValue(pago({ plan: 'pase_alumno', materia: 57, estado: 'rechazado' }))
    await ver({ pago: '41' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(T.gracias.rechazado)
    expect(screen.queryByText(T.gracias.aprobadoPase)).toBeNull()
  })

  it('un pago que no es de esta persona (o no existe) dice «No encontramos ese pago» y no muestra datos', async () => {
    leerPago.mockResolvedValue(null)
    await ver({ pago: '41' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(T.gracias.noEncontrado)
    expect(document.body.textContent).not.toContain('Plan Particular')
    expect(estadoVisible()).toBe('no_encontrado')
    expect(leerPago).toHaveBeenCalledWith('silvana', 41)
  })

  it('sin sesión o con un número de pago inválido no se lee nada de la base', async () => {
    getViewer.mockResolvedValue(null)
    await ver({ pago: '41' })
    expect(leerPago).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(T.gracias.noEncontrado)
    cleanup()
    getViewer.mockResolvedValue({ id: 'silvana' })
    await ver({ pago: 'abc' })
    expect(leerPago).not.toHaveBeenCalled()
  })

  it('si la lectura falla, dice «No encontramos ese pago» (no rompe la pantalla)', async () => {
    leerPago.mockRejectedValue(new Error('base caída'))
    await ver({ pago: '41' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(T.gracias.noEncontrado)
  })
})
