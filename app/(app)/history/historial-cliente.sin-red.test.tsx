// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import HistorialCliente from './historial-cliente'
import { CARGA_FALLIDA, ERRORES, MI_PROGRESO } from '@/lib/textos'

/** EQD3.1 · next-auth dice «sin sesión» también cuando lo que falló fue la red: Mi progreso las distingue. */
const actualizar = vi.hoisted(() => vi.fn(async () => null))
const sesion = vi.hoisted(() => ({ status: 'unauthenticated' }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: sesion.status, data: null, update: actualizar }) }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams('') }))
vi.mock('@/components/diagnostic-report-card', () => ({ DiagnosticReportCard: () => null }))

let red: 'cortada' | 'caida' | 'sin-sesion' | 'con-sesion' = 'cortada'
const pedidos: string[] = []
const deSesion = () => pedidos.filter((u) => u === '/api/auth/session').length

beforeEach(() => {
  red = 'cortada'
  sesion.status = 'unauthenticated'
  pedidos.length = 0
  actualizar.mockClear()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      pedidos.push(url)
      if (red === 'cortada') throw new TypeError('Failed to fetch')
      if (red === 'caida') return new Response('Error', { status: 503 })
      return new Response(JSON.stringify(red === 'con-sesion' ? { user: { name: 'Sofi de Prueba' } } : null), { status: 200 })
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const reintentar = () => screen.findByRole('button', { name: CARGA_FALLIDA.reintentar })

describe('Mi progreso · sin conexión no es sin sesión (EQD3.1)', () => {
  it.each(['cortada', 'caida'] as const)('con la red %s dice que no pudo conectarse, sin pedir que inicie sesión', async (como) => {
    red = como
    render(<HistorialCliente soloMaterias={false} />)
    expect(await reintentar()).toBeTruthy()
    expect(screen.getByText(ERRORES.sinConexion)).toBeTruthy()
    expect(screen.queryByText(MI_PROGRESO.sinSesion.detalle)).toBeNull()
  })

  it('quien de verdad no tiene sesión sigue viendo «Iniciá sesión»', async () => {
    red = 'sin-sesion'
    render(<HistorialCliente soloMaterias={false} />)
    expect(await screen.findByText(MI_PROGRESO.sinSesion.detalle)).toBeTruthy()
  })

  it('«Reintentar» con la sesión viva la relee; sigue sin red, sigue igual', async () => {
    render(<HistorialCliente soloMaterias={false} />)
    fireEvent.click(await reintentar())
    await waitFor(() => expect(deSesion()).toBe(2))
    expect(actualizar).not.toHaveBeenCalled()
    red = 'con-sesion'
    fireEvent.click(await reintentar())
    await waitFor(() => expect(actualizar).toHaveBeenCalledTimes(1))
  })

  it('al llegar no relee la sesión sola: `update` desmonta la pantalla y se repetiría sin fin', async () => {
    red = 'con-sesion'
    render(<HistorialCliente soloMaterias={false} />)
    await reintentar()
    expect(actualizar).not.toHaveBeenCalled()
  })

  it('al volver la red se vuelve a mirar solo', async () => {
    render(<HistorialCliente soloMaterias={false} />)
    await reintentar()
    await act(async () => {})
    red = 'sin-sesion'
    await act(async () => {
      window.dispatchEvent(new Event('online'))
    })
    expect(await screen.findByText(MI_PROGRESO.sinSesion.detalle)).toBeTruthy()
    expect(deSesion()).toBe(2)
  })

  it('con sesión no se pregunta nada de más', async () => {
    sesion.status = 'authenticated'
    render(<HistorialCliente soloMaterias={false} />)
    await waitFor(() => expect(pedidos.length).toBeGreaterThan(0))
    expect(deSesion()).toBe(0)
  })
})
