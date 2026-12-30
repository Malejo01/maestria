// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { PAGAR, PLAN } from '@/lib/textos'
import { OpcionesDePago } from './opciones-de-pago'

/** L59 (K16) · Un plan sin precio no dice «el pago es con el link»: todavía no está a la venta. */
afterEach(cleanup)

describe('K16 · opciones sin precio', () => {
  it('sin ningún precio: no está a la venta', () => {
    render(<OpcionesDePago opcion={{ nivel: 1, cupo: 5, mensual: null, pase: null }} />)
    expect(screen.getByText(PAGAR.sinPrecio)).toBeTruthy()
    expect(screen.queryByText(PLAN.opciones.sinPago)).toBeNull()
  })
  it('con precio y sin link, lo de siempre', () => {
    render(<OpcionesDePago opcion={{ nivel: 1, cupo: 5, mensual: { monto: 100, link: null }, pase: null }} />)
    expect(screen.getByText(PLAN.opciones.sinPago)).toBeTruthy()
  })
})
