// @vitest-environment jsdom
/** ux77 · Sin forma de pagar no se pide la declaración; a una alumna no se le muestra el ejemplo de código de docentes. */
import { readFileSync } from 'node:fs'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { pedirJson } from '@/lib/pedir-json'
import type { PedidoDePago } from '@/lib/pagos'
import { PAGAR as T } from '@/lib/textos'
import { ResumenDePago } from './resumen-de-pago'

vi.mock('@/lib/pedir-json', () => ({ pedirJson: vi.fn() }))
const pase = { plan: 'pase_alumno', forma: 'pase', cantidad: 1, materia: 3 } as unknown as PedidoDePago
const particular = { plan: 'particular', forma: 'mensual', cantidad: 1 } as PedidoDePago
const cobro = { montoLista: 6000, monto: 6000, descripcion: 'Pase por materia' }
afterEach(cleanup)

async function montar(pedido: PedidoDePago, manual: object) {
  vi.mocked(pedirJson).mockResolvedValue({ data: { cobro, codigo: null, conCheckout: false, manual, canje: false } } as never)
  render(<ResumenDePago pedido={pedido} />)
  await screen.findByText('Pase por materia')
}

describe('sin forma de pagar', () => {
  it('lo dice, sin casilla ni link de Mercado Pago', async () => {
    await montar(pase, { link: null, whatsapp: null })
    expect(screen.getByText('Todavía no se puede pagar desde acá.')).toBeTruthy()
    expect(screen.queryByText(T.sinCheckout)).toBeNull()
    expect(screen.queryByText(T.declaracionAdulto)).toBeNull()
    expect(screen.getByRole('link', { name: 'Volver a mi materia' }).getAttribute('href')).toBe('/autodidacta/3')
  })
  it('en el plan de la docente no hay materia a la que volver', async () => {
    await montar(particular, { link: null, whatsapp: null })
    expect(screen.queryByRole('link', { name: 'Volver a mi materia' })).toBeNull()
  })
  it('la columna de /precios/pagar va centrada', () => {
    expect(readFileSync('app/(publica)/precios/pagar/page.tsx', 'utf8')).toContain('className="mx-auto w-full max-w-md')
  })
  it('con solo WhatsApp no habla de un link de Mercado Pago', async () => {
    await montar(particular, { link: null, whatsapp: 'https://wa.me/1' })
    expect(screen.queryByText(T.sinCheckout)).toBeNull()
    expect(screen.getByRole('link', { name: new RegExp(T.escribile) })).toBeTruthy()
  })
  it('con link fijo, sí', async () => {
    await montar(particular, { link: 'https://mpago.la/x', whatsapp: null })
    expect(screen.getByText(T.sinCheckout)).toBeTruthy()
  })
  it('con WhatsApp, como antes', async () => {
    await montar(pase, { link: null, whatsapp: 'https://wa.me/1' })
    expect(screen.queryByText('Todavía no se puede pagar desde acá.')).toBeNull()
    expect(screen.getByText(T.declaracionAdulto)).toBeTruthy()
  })
})

describe('el ejemplo del código', () => {
  it('en el pase no nombra «FUNDADORA»', async () => {
    await montar(pase, { link: null, whatsapp: null })
    expect(screen.getByLabelText(T.tenesUnCodigo).getAttribute('placeholder')).toBeNull()
  })
  it('en el plan de la docente, sí', async () => {
    await montar(particular, { link: null, whatsapp: null })
    expect(screen.getByLabelText(T.tenesUnCodigo).getAttribute('placeholder')).toBe('FUNDADORA-…')
  })
})
