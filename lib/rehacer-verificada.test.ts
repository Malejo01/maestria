import { describe, expect, it, vi } from 'vitest'
import { rehacerVerificada } from './rehacer-verificada'
import type { ResultadoDeVerificacion } from './verificar-pregunta'

const gen = () => {
  let n = 0
  return vi.fn(async () => ({ ok: true as const, pregunta: { n: ++n } }))
}
const veredictos = (...estados: ResultadoDeVerificacion['estado'][]) => {
  const cola = [...estados]
  return vi.fn(async () => ({ estado: cola.shift() ?? 'ok' }) as ResultadoDeVerificacion)
}

describe('rehacerVerificada', () => {
  it('ok a la primera: una sola generación, sin marca', async () => {
    const g = gen()
    expect(await rehacerVerificada({ generar: g, verificar: veredictos('ok') })).toEqual({ tipo: 'ok', pregunta: { n: 1 }, sinVerificar: false })
    expect(g).toHaveBeenCalledTimes(1)
  })

  it('mal y después ok: devuelve la segunda', async () => {
    const g = gen()
    expect(await rehacerVerificada({ generar: g, verificar: veredictos('mal', 'ok') })).toEqual({ tipo: 'ok', pregunta: { n: 2 }, sinVerificar: false })
    expect(g).toHaveBeenCalledTimes(2)
  })

  it('mal dos veces: clave dudosa, no entrega nada', async () => {
    const g = gen()
    expect(await rehacerVerificada({ generar: g, verificar: veredictos('mal', 'mal') })).toEqual({ tipo: 'clave_dudosa' })
    expect(g).toHaveBeenCalledTimes(2)
  })

  it('el verificador no responde: sale marcada, sin segundo intento', async () => {
    const g = gen()
    expect(await rehacerVerificada({ generar: g, verificar: veredictos('sin_verificar') })).toEqual({ tipo: 'ok', pregunta: { n: 1 }, sinVerificar: true })
    expect(g).toHaveBeenCalledTimes(1)
  })

  it('tipo que no se verifica (no_aplica): sale sin marca', async () => {
    expect(await rehacerVerificada({ generar: gen(), verificar: veredictos('no_aplica') })).toMatchObject({ tipo: 'ok', sinVerificar: false })
  })

  it('ninguno (sin verificador): no verifica y no marca', async () => {
    const g = gen()
    expect(await rehacerVerificada({ generar: g, verificar: null })).toEqual({ tipo: 'ok', pregunta: { n: 1 }, sinVerificar: false })
  })

  it('si la generación falla, devuelve su mensaje', async () => {
    const r = await rehacerVerificada({ generar: async () => ({ ok: false, mensaje: 'no hubo' }), verificar: veredictos('ok') })
    expect(r).toEqual({ tipo: 'sin_pregunta', mensaje: 'no hubo' })
  })
})
