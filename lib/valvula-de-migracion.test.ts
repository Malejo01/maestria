import { beforeEach, describe, expect, it, vi } from 'vitest'

const { captureRouteFailure } = vi.hoisted(() => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure }))

import { avisarFalloDeValvula, esFaltaDeMigracion, faltaLaTabla, olvidarAvisosDeValvulas } from './valvula-de-migracion'

beforeEach(() => {
  vi.clearAllMocks()
  olvidarAvisosDeValvulas()
})

describe('esFaltaDeMigracion', () => {
  it('42P01 y 42703 sí; el resto no', () => {
    expect(esFaltaDeMigracion({ code: '42P01' })).toBe(true)
    expect(esFaltaDeMigracion({ code: '42703' })).toBe(true)
    expect(esFaltaDeMigracion({ code: '57014' })).toBe(false)
    expect(esFaltaDeMigracion(new Error('timeout'))).toBe(false)
    expect(esFaltaDeMigracion(null)).toBe(false)
  })
})

describe('avisarFalloDeValvula', () => {
  it('una falta de migración no se avisa', () => {
    avisarFalloDeValvula('tieneLa062', Object.assign(new Error('column does not exist'), { code: '42703' }))
    expect(captureRouteFailure).not.toHaveBeenCalled()
  })

  it('un error pasajero se avisa, sin el mensaje original ni el pedido', () => {
    const error = Object.assign(new Error('connection to ana@ejemplo.com failed: SELECT ... valores'), { code: 'ECONNRESET', requestBodyValues: { x: 1 } })
    avisarFalloDeValvula('tieneLa060', error)
    expect(captureRouteFailure).toHaveBeenCalledTimes(1)
    const [enviado, contexto] = captureRouteFailure.mock.calls[0]
    expect(contexto).toEqual({ endpoint: 'lib/valvula-de-migracion', operation: 'tieneLa060' })
    expect(enviado).not.toBe(error)
    expect(String((enviado as Error).message)).toContain('tieneLa060')
    expect(String((enviado as Error).message)).not.toContain('ana@ejemplo.com')
  })

  it('una vez por minuto y por válvula', () => {
    const e = new Error('timeout')
    avisarFalloDeValvula('a', e, 1_000)
    avisarFalloDeValvula('a', e, 30_000)
    avisarFalloDeValvula('b', e, 30_000)
    avisarFalloDeValvula('a', e, 62_000)
    expect(captureRouteFailure).toHaveBeenCalledTimes(3)
  })

  it('si el aviso mismo falla, no lanza', () => {
    captureRouteFailure.mockImplementationOnce(() => {
      throw new Error('sentry caído')
    })
    expect(() => avisarFalloDeValvula('x', new Error('t'))).not.toThrow()
  })
})

describe('faltaLaTabla (LS335b)', () => {
  it('solo la tabla (42P01): la columna (42703) y lo demás no', () => {
    expect(faltaLaTabla({ code: '42P01' })).toBe(true)
    for (const e of [{ code: '42703' }, { code: '23505' }, {}, null, undefined, 'x']) expect(faltaLaTabla(e)).toBe(false)
  })
})
