// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { OpcionesDePago } from './opciones-de-pago'
import { PLAN, PAGAR } from '@/lib/textos'
import type { OpcionDePago } from '@/lib/planes'

const T = PLAN.opciones
const sinLink: OpcionDePago = { nivel: 1, cupo: 5, mensual: { monto: 1000, link: null }, pase: null }

afterEach(cleanup)

describe('L52 · C621 · sin link de pago', () => {
  it('con checkout y precio, lleva a /precios y no dice que no se puede pagar', () => {
    render(<OpcionesDePago opcion={{ ...sinLink, checkout: true }} />)
    expect(screen.getByRole('link', { name: T.verPlanesYPrecios }).getAttribute('href')).toBe('/precios')
    expect(screen.queryByText(T.sinPago)).toBeNull()
  })

  it('sin checkout, el texto de siempre', () => {
    render(<OpcionesDePago opcion={sinLink} />)
    expect(screen.getByText(T.sinPago)).toBeTruthy()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('con checkout pero sin ningún precio cargado, todavía no está a la venta (L59 K16)', () => {
    render(<OpcionesDePago opcion={{ nivel: 1, cupo: 5, mensual: null, pase: null, checkout: true }} />)
    expect(screen.getByText(PAGAR.sinPrecio)).toBeTruthy()
  })

  it('con link, los botones de siempre', () => {
    render(<OpcionesDePago opcion={{ ...sinLink, mensual: { monto: 1000, link: 'https://mpago.la/x' }, checkout: true }} />)
    expect(screen.getByRole('link', { name: new RegExp(T.pagarMensual) })).toBeTruthy()
    expect(screen.queryByRole('link', { name: T.verPlanesYPrecios })).toBeNull()
  })
})
