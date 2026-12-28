// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'

/** L39-a (C524) · La portada del admin abre con «Para atender». */
const m = vi.hoisted(() => ({ atender: vi.fn() }))
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND') }, useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => ({ id: 'admin' }) }))
vi.mock('@/lib/salud-server', () => ({ alertasActuales: async () => [], leerParaAtender: m.atender }))
vi.mock('@/lib/admin/portada-server', () => ({
  leerPortada: async () => ({
    hoy: { docentesActivos: 0, alumnosQueRespondieron: 0, intentos: 0, reportesNuevos: 0 },
    tarjetas: { reportesNuevos: 0, trabados: 0, ia: null, planes: { prueba: 0, vencenEstaSemana: 1, vencidos: 0 }, docentes: 0 },
  }),
}))
vi.mock('@/lib/gasto-ia-server', () => ({ gastoPorDocentePorDia: async () => { throw new Error('x') } }))
vi.mock('@/lib/topes-por-plan-server', () => ({ leerTopesObservados: async () => null }))
vi.mock('@/components/admin/links-por-canal', () => ({ LinksPorCanal: () => null }))

import AdminPage from './page'
import { ADMIN } from '@/lib/textos'

const T = ADMIN.paraAtender
const cero = { devolver: 0, revisar: 0, pedidos: 0, lotes: { cuantos: 0, programas: [] }, respaldoSinConfigurar: false }
const atender = () => screen.getByRole('region', { name: T.titulo })

beforeEach(() => m.atender.mockResolvedValue(cero))
afterEach(cleanup)

describe('C524 · «Para atender»', () => {
  it('cuenta y enlaza cada cosa, antes que «Hoy»', async () => {
    m.atender.mockResolvedValue({ devolver: 1, revisar: 2, pedidos: 1, lotes: { cuantos: 1, programas: [{ clave: 'abc', nombre: 'A' }] }, respaldoSinConfigurar: true })
    render(await AdminPage())
    const enlaces = within(atender()).getAllByRole('link')
    expect(enlaces.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      [T.devolver(1), '/admin/planes#para-devolver'],
      [T.revisar(2), '/admin/salud#salud-pagos'],
      [T.pedidos(1), '/admin/programas'],
      [T.lotes(1), '/admin/programas/abc'],
      [T.respaldo, '/admin/salud#salud-respaldo'],
    ])
    expect(screen.getAllByRole('heading', { level: 2 })[0].textContent).toBe(T.titulo)
    expect(screen.queryByText(T.nada)).toBeNull()
  })

  it('sin nada, lo dice', async () => {
    render(await AdminPage())
    expect(within(atender()).getByText('No hay nada pendiente.')).toBeTruthy()
  })

  it('si algo no se pudo leer, no asegura que no hay nada', async () => {
    m.atender.mockResolvedValue({ ...cero, pedidos: null })
    render(await AdminPage())
    expect(within(atender()).queryByText(T.nada)).toBeNull()
    expect(within(atender()).getByText(T.sinRevisar(T.nombres.pedidos))).toBeTruthy()
  })

  it('la tarjeta de Programas cuenta los pedidos sin publicar; sin ninguno dice lo de siempre', async () => {
    const tarjeta = () => screen.getAllByRole('link').find((a) => a.textContent?.startsWith(ADMIN.secciones.programas))!
    render(await AdminPage())
    expect(tarjeta().textContent).toBe(ADMIN.secciones.programas + ADMIN.tarjetas.programas)
    cleanup()
    m.atender.mockResolvedValue({ ...cero, pedidos: 2 })
    render(await AdminPage())
    expect(tarjeta().textContent).toBe(ADMIN.secciones.programas + T.pedidos(2))
  })

  it('C531 · «1 vence», en singular', async () => {
    render(await AdminPage())
    expect(screen.getByText(/1 vence esta semana/)).toBeTruthy()
  })
})
