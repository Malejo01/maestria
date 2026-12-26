// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/react'
import { ResumenDePago } from './resumen-de-pago'
import { pedirJson } from '@/lib/pedir-json'
import type { PedidoDePago } from '@/lib/pagos'

vi.mock('@/lib/pedir-json', () => ({ pedirJson: vi.fn() }))
const pedirMock = vi.mocked(pedirJson)
afterEach(() => {
  cleanup()
  pedirMock.mockReset()
})

/** COM4d · El resumen del pago de un pase del instituto: el nombre, la fecha, el total y la casilla de BO2. Montos inventados. */
describe('ResumenDePago · COM4d · un pase del instituto', () => {
  const pedido = { plan: 'pase_alumno', forma: 'pase', cantidad: 1, materia: 57, alcance: 'mesa_todas' } as PedidoDePago
  const resumen = {
    data: {
      conCheckout: true,
      cobro: { descripcion: 'Pase · Todas mis materias de esta mesa · hasta el 12/3/2027', montoLista: 8000, monto: 6000, dias: 0, pedido, descuentoInstituto: 25, alcance: 'mesa_todas' },
      codigo: null,
      manual: null,
      canje: false,
      descuentoInstituto: 25,
    },
  } as never

  it('pide el resumen con el alcance y muestra el nombre, la fecha, el total y la casilla de la declaración', async () => {
    pedirMock.mockResolvedValue(resumen)
    const { container } = render(<ResumenDePago pedido={pedido} />)
    await waitFor(() => expect(container.querySelector('[data-total]')).toBeTruthy())
    expect(JSON.parse((pedirMock.mock.calls[0][1] as { body: string }).body)).toMatchObject({ plan: 'pase_alumno', materia: 57, alcance: 'mesa_todas' })
    expect(container.textContent).toContain('Todas mis materias de esta mesa')
    expect(container.textContent).toContain('hasta el 12/3/2027')
    expect(container.querySelector('[data-total]')?.getAttribute('data-total')).toBe('6000')
    expect(container.querySelector('[data-declaracion-adulto] input')).toBeTruthy()
  })

  it('sin el token de Mercado Pago (camino manual): el aviso y la casilla igual', async () => {
    pedirMock.mockResolvedValue({ data: { ...(resumen as { data: object }).data, conCheckout: false, manual: { link: 'https://pago.example/link', whatsapp: null } } } as never)
    const { container } = render(<ResumenDePago pedido={pedido} />)
    await waitFor(() => expect(container.querySelector('[data-pago-manual]')).toBeTruthy())
    expect(container.querySelector('[data-declaracion-adulto] input')).toBeTruthy()
  })
})
