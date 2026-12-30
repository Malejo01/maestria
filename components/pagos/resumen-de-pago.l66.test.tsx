// @vitest-environment jsdom
/** L66 (ux87) · El resumen del pase de «Me preparo solo» dice qué trae y hasta cuándo. Datos ficticios. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

vi.mock('@/lib/pedir-json', () => ({ pedirJson: vi.fn() }))

import { pedirJson } from '@/lib/pedir-json'
import type { PedidoDePago } from '@/lib/pagos'
import { ResumenDePago } from './resumen-de-pago'

afterEach(cleanup)

const montar = (pedido: object, cobro: object) => {
  vi.mocked(pedirJson).mockResolvedValue({ data: { codigo: null, conCheckout: false, canje: false, manual: { link: null, whatsapp: null }, cobro: { descripcion: 'Plan', montoLista: 4500, monto: 4500, ...cobro } } } as never)
  render(<ResumenDePago pedido={pedido as PedidoDePago} />)
}

describe('el resumen dice qué trae el pase', () => {
  it('del pase de una materia: simulacros y práctica hasta el día que se acredita', async () => {
    montar({ plan: 'pase_alumno', forma: 'pase', cantidad: 1, materia: 7 }, { paseHasta: '2027-03-12' })
    expect(await screen.findByText('Con el pase tenés simulacros y seguís practicando hasta el 12/3/2027.')).toBeTruthy()
  })

  it('en el plan de una docente no aparece', async () => {
    montar({ plan: 'particular', forma: 'mensual', cantidad: 1 }, {})
    await screen.findByText('Plan', { selector: 'dd' })
    expect(screen.queryByText(/simulacros/)).toBeNull()
  })
})
