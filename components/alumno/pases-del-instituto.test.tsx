// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

const { signIn } = vi.hoisted(() => ({ signIn: vi.fn() }))
vi.mock('next-auth/react', () => ({ signIn, getProviders: async () => ({ google: {} }) }))

import { PasesDelInstituto } from './pases-del-instituto'
import type { OfertaDelPase } from '@/lib/pases-del-instituto'

/** COM4d · Los tres pases del instituto en la materia. Montos y fechas inventados. */
const oferta = (alcance: OfertaDelPase['alcance'], extra: Partial<OfertaDelPase> = {}): OfertaDelPase => ({
  alcance,
  montoLista: 4000,
  monto: 4000,
  descuentoInstituto: null,
  turno: 'Mesa de prueba',
  hasta: '2027-03-12',
  ...extra,
})
const TRES = [oferta('mesa_materia'), oferta('mesa_todas', { montoLista: 8000, monto: 8000 }), oferta('cuatrimestral', { montoLista: 12000, monto: 12000, hasta: '2027-07-02' })]

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('PasesDelInstituto · COM4d', () => {
  it('muestra los tres con su nombre, su fecha límite y un botón al resumen con el alcance', () => {
    render(<PasesDelInstituto materiaId={57} ofertas={TRES} />)
    expect(screen.getByText('Una materia por mesa')).toBeTruthy()
    expect(screen.getByText('Todas mis materias de esta mesa')).toBeTruthy()
    expect(screen.getByText('Cuatrimestral')).toBeTruthy()
    expect(screen.getAllByText('Vale hasta el 12/3/2027')).toHaveLength(2)
    expect(screen.getByText('Vale hasta el 2/7/2027')).toBeTruthy()
    const link = screen.getByRole('link', { name: 'Sacar este pase: Todas mis materias de esta mesa' })
    expect(link.getAttribute('href')).toBe('/precios/pagar?plan=pase_alumno&forma=pase&materia=57&alcance=mesa_todas')
    expect(screen.getAllByRole('link')).toHaveLength(3)
  })

  it('el nombre accesible de cada botón empieza por lo que se ve', () => {
    render(<PasesDelInstituto materiaId={57} ofertas={TRES} />)
    for (const l of screen.getAllByRole('link')) expect((l.getAttribute('aria-label') ?? '').startsWith(l.textContent ?? '')).toBe(true)
  })

  it('con el beneficio: la lista tachada, el precio con el beneficio y la línea del porcentaje; sin él, solo la lista', () => {
    const { container, rerender } = render(<PasesDelInstituto materiaId={57} ofertas={[oferta('mesa_todas', { montoLista: 8000, monto: 6000, descuentoInstituto: 25 })]} />)
    expect(container.querySelector('s')?.textContent).toMatch(/8\.000/)
    expect(screen.getByText(/6\.000/)).toBeTruthy()
    expect(screen.getByText('Beneficio para estudiantes de tu instituto: 25 % off')).toBeTruthy()
    rerender(<PasesDelInstituto materiaId={57} ofertas={[oferta('mesa_todas', { montoLista: 8000, monto: 8000 })]} />)
    expect(container.querySelector('s')).toBeNull()
    expect(screen.queryByText(/Beneficio para estudiantes/)).toBeNull()
  })

  it('dice lo del efectivo debajo de los botones', () => {
    render(<PasesDelInstituto materiaId={57} ofertas={TRES} />)
    expect(screen.getByText('Si pagás en efectivo, el pase se activa cuando se acredita el pago, en uno o dos días hábiles.')).toBeTruthy()
  })

  it('el invitado ve las ofertas y el botón de entrar, sin ningún enlace de pago', async () => {
    const { container } = render(<PasesDelInstituto materiaId={57} ofertas={TRES} invitado volverA="/i/demo" />)
    expect(screen.getByText('Todas mis materias de esta mesa')).toBeTruthy()
    expect(screen.getByText('Para sacar el pase, entrá con tu cuenta de Google. Lo que practicaste viene con vos.')).toBeTruthy()
    expect(container.querySelector('a[href*="/precios/pagar"]')).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Entrar con Google' }))
    await waitFor(() => expect(signIn).toHaveBeenCalledWith('google', { callbackUrl: '/i/demo' }))
  })

  it('sin ofertas no dibuja nada', () => {
    const { container } = render(<PasesDelInstituto materiaId={57} ofertas={[]} />)
    expect(container.innerHTML).toBe('')
  })
})
