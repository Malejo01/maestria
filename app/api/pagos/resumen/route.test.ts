import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS499 · POST /api/pagos/resumen: el monto lo calcula el servidor y el pase de alumno es del dueño de la materia. */
const { pagadorDelPedido, resumenDelPago, captureRouteFailure } = vi.hoisted(() => ({
  pagadorDelPedido: vi.fn(),
  resumenDelPago: vi.fn(),
  captureRouteFailure: vi.fn(),
}))

vi.mock('@/lib/pagador-del-pedido', () => ({ pagadorDelPedido }))
vi.mock('@/lib/pagos-server', () => ({ resumenDelPago }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure }))

import { POST } from './route'

const pedido = (cuerpo: unknown) => new Request('http://x/api/pagos/resumen', { method: 'POST', body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) })
const mensual = { plan: 'particular', forma: 'mensual', cantidad: 2 }

beforeEach(() => {
  vi.clearAllMocks()
  pagadorDelPedido.mockResolvedValue({ ok: true, id: 'doc-1', email: 'd@x.test', materia: null })
  resumenDelPago.mockResolvedValue({ total: 100 })
})

describe('LS499 · POST /api/pagos/resumen', () => {
  it('un pedido ilegible o inválido: 400 sin mirar quién paga', async () => {
    for (const cuerpo of ['no es json', {}, { plan: 'otro', forma: 'mensual' }, { plan: 'pase_alumno', forma: 'pase', cantidad: 1 }, { plan: 'aula', forma: 'pase', cantidad: 2 }]) {
      expect((await POST(pedido(cuerpo))).status).toBe(400)
    }
    expect(pagadorDelPedido).not.toHaveBeenCalled()
    expect(resumenDelPago).not.toHaveBeenCalled()
  })

  it('sin sesión de quien debe pagar: 401 y no se calcula nada', async () => {
    pagadorDelPedido.mockResolvedValue({ ok: false, status: 401 })
    expect((await POST(pedido(mensual))).status).toBe(401)
    expect(resumenDelPago).not.toHaveBeenCalled()
  })

  it('el pase de una materia que no es del alumno: 404 y no se calcula nada', async () => {
    pagadorDelPedido.mockResolvedValue({ ok: false, status: 404 })
    const res = await POST(pedido({ plan: 'pase_alumno', forma: 'pase', cantidad: 1, materia: 77 }))
    expect(res.status).toBe(404)
    expect(resumenDelPago).not.toHaveBeenCalled()
  })

  it('camino feliz: el resumen se calcula con el id de quien paga y el código, no con un monto del cuerpo', async () => {
    const res = await POST(pedido({ ...mensual, codigo: 'AMIGA', total: 1, monto: 1 }))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ total: 100 })
    expect(resumenDelPago).toHaveBeenCalledWith('doc-1', { plan: 'particular', forma: 'mensual', cantidad: 2 }, 'AMIGA', null)
  })

  it('un código que no es texto se trata como vacío', async () => {
    await POST(pedido({ ...mensual, codigo: 5 }))
    expect(resumenDelPago.mock.calls[0][2]).toBe('')
  })

  it('el cálculo falla: 500 y se informa', async () => {
    resumenDelPago.mockRejectedValue(new Error('x'))
    expect((await POST(pedido(mensual))).status).toBe(500)
    expect(captureRouteFailure).toHaveBeenCalledOnce()
  })
})

describe('COM4c · el resumen de un pase del instituto', () => {
  const conAlcance = { plan: 'pase_alumno', forma: 'pase', cantidad: 1, materia: 77, alcance: 'mesa_todas' }
  it('un alcance que no existe: 400 sin mirar quién paga', async () => {
    expect((await POST(pedido({ ...conAlcance, alcance: 'anual' }))).status).toBe(400)
    expect(pagadorDelPedido).not.toHaveBeenCalled()
  })
  it('el alcance llega al cálculo', async () => {
    pagadorDelPedido.mockResolvedValue({ ok: true, id: 'alu-1', email: null, materia: 'Probabilidad' })
    await POST(pedido(conAlcance))
    expect(resumenDelPago.mock.calls[0][1]).toMatchObject({ alcance: 'mesa_todas', materia: 77 })
  })
  it('si el servidor dice que el pedido no vale (sin la 081, sin turno), es un 400 y no un resumen vacío', async () => {
    pagadorDelPedido.mockResolvedValue({ ok: true, id: 'alu-1', email: null, materia: 'Probabilidad' })
    resumenDelPago.mockResolvedValue({ cobro: null, pedidoInvalido: true })
    const res = await POST(pedido(conAlcance))
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBeTruthy()
  })
  it('si el servidor explica por qué (ya es gratis, ya tiene el pase), el 400 lleva ese texto', async () => {
    pagadorDelPedido.mockResolvedValue({ ok: true, id: 'alu-1', email: null, materia: 'Probabilidad' })
    resumenDelPago.mockResolvedValue({ cobro: null, pedidoInvalido: true, error: 'Esta materia es gratis durante el piloto.' })
    const res = await POST(pedido(conAlcance))
    expect((await res.json()).error).toBe('Esta materia es gratis durante el piloto.')
  })
})
