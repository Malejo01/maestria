import { createHmac } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** L40-f (H6) · El básico del instituto sobrevive al borrado de la cuenta. Datos ficticios. */
const { sqlMock, captura } = vi.hoisted(() => ({ sqlMock: vi.fn(), captura: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: captura }))
vi.mock('@/lib/portal-institucion-server', () => ({ institutoDeLaMateria: vi.fn(async () => ({ id: 1 })), portalDeLaMateria: vi.fn() }))

import { accesoParaGenerar, usosDelBasicoConservados, usosDelBasicoParaConservar } from './autodidacta-server'
import { marcaDeCuentaBorrada } from './marca-de-cuenta-borrada'

const AHORA = new Date('2027-05-20T15:00:00.000Z')
const falta = (code: string) => Object.assign(new Error('falta'), { code })
const uso = (programa: number, tipo: string, creado: string) => ({ programa_compartido_id: programa, tipo, creado_el: creado })
const consulta = (partes: unknown) => (partes as string[]).join('?')

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('AUTH_SECRET', 'secreto-de-prueba')
  vi.stubEnv('MAESTRIA_BASICO_TOPE', '1')
  vi.stubEnv('MAESTRIA_PILOTO_GRATIS_HASTA', '2027-03-15')
})
afterEach(() => vi.unstubAllEnvs())

describe('marcaDeCuentaBorrada', () => {
  it('la fórmula de B: HMAC del email normalizado', () => {
    const esperado = createHmac('sha256', 's').update('cuenta-borrada:persona@prueba.test').digest('hex')
    expect(marcaDeCuentaBorrada('  Persona@Prueba.test ', 's')).toBe(esperado)
  })
})

describe('usosDelBasicoParaConservar', () => {
  it('devuelve la materia del instituto, el tipo y la fecha en ISO; sin user_id ni program_id; con LIMIT', async () => {
    sqlMock.mockResolvedValue([{ programa_compartido_id: '7', tipo: 'practica', creado_el: new Date('2027-05-02T10:00:00Z') }])
    expect(await usosDelBasicoParaConservar('u-ficticio')).toEqual([uso(7, 'practica', '2027-05-02T10:00:00.000Z')])
    const q = consulta(sqlMock.mock.calls[0][0])
    expect(q).toMatch(/LIMIT/)
    expect(q).toMatch(/programa_compartido_id/)
    expect(sqlMock.mock.calls[0]).toContain(31)
  })

  it.each(['42P01', '42703'])('sin la migración (%s): lista vacía y sin aviso', async (code) => {
    sqlMock.mockRejectedValue(falta(code))
    expect(await usosDelBasicoParaConservar('u')).toEqual([])
    expect(captura).not.toHaveBeenCalled()
  })

  it('otro error no impide borrar la cuenta: lista vacía y aviso', async () => {
    sqlMock.mockRejectedValue(new Error('base caída'))
    expect(await usosDelBasicoParaConservar('u')).toEqual([])
    expect(captura).toHaveBeenCalled()
  })
})

describe('usosDelBasicoConservados', () => {
  it('lee la lista y descarta lo mal formado', async () => {
    const bueno = uso(7, 'practica', '2027-05-02T10:00:00.000Z')
    sqlMock.mockResolvedValue([{ usos_del_basico: [bueno, null, { tipo: 'practica' }, uso(7, 'otra-cosa', '2027-05-02'), uso(7, 'practica', 'ayer')] }])
    expect(await usosDelBasicoConservados('m')).toEqual([bueno])
    expect(consulta(sqlMock.mock.calls[0][0])).toMatch(/LIMIT/)
  })

  it('sin fila, sin columna o con error: lista vacía', async () => {
    sqlMock.mockResolvedValueOnce([]).mockRejectedValueOnce(falta('42703')).mockRejectedValueOnce(new Error('x'))
    expect(await usosDelBasicoConservados('m')).toEqual([])
    expect(await usosDelBasicoConservados('m')).toEqual([])
    expect(captura).not.toHaveBeenCalled()
    expect(await usosDelBasicoConservados('m')).toEqual([])
    expect(captura).toHaveBeenCalledTimes(1)
  })
})

describe('el cupo del mes suma lo conservado', () => {
  const base = (conservados: unknown, propios: unknown[] = []) =>
    sqlMock.mockImplementation(async (partes: unknown) => {
      const q = consulta(partes)
      if (q.includes('usos_del_basico')) {
        if (conservados instanceof Error) throw conservados
        return [{ usos_del_basico: conservados }]
      }
      if (q.includes('SELECT email FROM users')) return [{ email: 'persona@prueba.test' }]
      if (q.includes('AS pase_hasta')) return [{ user_id: 'u', pase_hasta: null, programa_compartido_id: '7' }]
      if (q.includes('creado_el >=')) return propios
      if (q.includes('AS programa_compartido_id')) return [{ programa_compartido_id: '7' }]
      return []
    })
  const quedan = async () => {
    const r = await accesoParaGenerar('u', 50, AHORA)
    if (!('acceso' in r)) throw new Error('sin acceso')
    return r.acceso.quedan.practica
  }

  it('resta los de la misma materia del instituto desde el 1.º del mes argentino, y no los demás', async () => {
    base([])
    const sinNada = await quedan()
    base([
      uso(7, 'practica', '2027-05-01T03:00:00.000Z'), // 1/5 00:00 en Argentina: cuenta
      uso(7, 'practica', '2027-05-01T02:59:00.000Z'), // abril en Argentina
      uso(8, 'practica', '2027-05-10T12:00:00.000Z'), // otra materia
    ])
    expect(await quedan()).toBe(sinNada! - 1)
  })

  it.each([falta('42P01'), falta('42703'), new Error('base caída')])('si la lectura conservada falla, queda como hoy (%s)', async (error) => {
    base([])
    const hoy = await quedan()
    base(error)
    expect(await quedan()).toBe(hoy)
  })
})
