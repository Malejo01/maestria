/** CQ1 · el candado y el NOT EXISTS van en la misma transacción; la hora firmada es la clave. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { resultado, transaction } = vi.hoisted(() => {
  const resultado = { inserta: true, falla: null as unknown }
  const transaction = vi.fn(async (consultas: unknown[]) => {
    if (resultado.falla) throw resultado.falla
    return consultas.map((c) => ((c as { texto: string }).texto.includes('INSERT INTO autodidacta_usos') ? (resultado.inserta ? [{ id: 1 }] : []) : []))
  })
  return { resultado, transaction }
})

vi.mock('@/lib/db', () => ({
  sql: Object.assign((strings: TemplateStringsArray, ...valores: unknown[]) => ({ texto: strings.join('?'), valores }), { transaction }),
}))

import { cobrarDiagnosticoUnaVez } from './cobro-del-diagnostico-server'

beforeEach(() => {
  transaction.mockClear()
  resultado.inserta = true
  resultado.falla = null
})

describe('cobrarDiagnosticoUnaVez', () => {
  it('manda en UNA transacción: primero el candado, después el INSERT condicionado', async () => {
    expect(await cobrarDiagnosticoUnaVez('u1', 7, 1_700_000_000_000)).toBe(true)
    expect(transaction).toHaveBeenCalledTimes(1)
    const [lock, insert] = transaction.mock.calls[0][0] as { texto: string; valores: unknown[] }[]
    expect(lock.texto).toContain('pg_advisory_xact_lock')
    expect(lock.valores.join('|')).toContain('uso-diagnostico:u1:7')
    expect(insert.texto).toContain('INSERT INTO autodidacta_usos')
    expect(insert.texto).toMatch(/WHERE NOT EXISTS[\s\S]*tipo = 'diagnostico'[\s\S]*creado_el/)
    expect(insert.valores).toContain(1_700_000_000_000)
    expect(insert.valores).toContain('u1')
    expect(insert.valores).toContain(7)
  })

  it('devuelve false si la fila ya estaba (no cobra dos veces)', async () => {
    resultado.inserta = false
    expect(await cobrarDiagnosticoUnaVez('u1', 7, 5)).toBe(false)
  })

  it('sin la 041 no hace nada y no rompe', async () => {
    resultado.falla = Object.assign(new Error('relation "autodidacta_usos" does not exist'), { code: '42P01' })
    expect(await cobrarDiagnosticoUnaVez('u1', 7, 5)).toBe(false)
  })

  it('un error que no es de migración sube (el llamador decide)', async () => {
    resultado.falla = new Error('conexión caída')
    await expect(cobrarDiagnosticoUnaVez('u1', 7, 5)).rejects.toThrow('conexión caída')
  })
})

import { cobroEsValido, firmarCobro } from './cobro-del-diagnostico-server'

describe('firmarCobro / cobroEsValido', () => {
  it('un cobro firmado vale para su usuario y su materia', async () => {
    const cobro = await firmarCobro('u1', 7)
    expect(await cobroEsValido('u1', 7, cobro)).toBe(true)
  })

  it('no vale para otro usuario, otra materia, con una hora cambiada o con un byte de la firma cambiado', async () => {
    const cobro = await firmarCobro('u1', 7)
    expect(await cobroEsValido('u2', 7, cobro)).toBe(false)
    expect(await cobroEsValido('u1', 8, cobro)).toBe(false)
    expect(await cobroEsValido('u1', 7, { ...cobro, emitidoEn: cobro.emitidoEn + 1 })).toBe(false)
    const cambiada = cobro.firma.slice(0, -1) + (cobro.firma.endsWith('A') ? 'B' : 'A')
    expect(await cobroEsValido('u1', 7, { ...cobro, firma: cambiada })).toBe(false)
  })

  it('vencido (más de 8 días) o del futuro: no vale aunque la firma sea auténtica', async () => {
    const vieja = await firmarCobro('u1', 7, Date.now() - 9 * 24 * 3600_000)
    expect(await cobroEsValido('u1', 7, vieja)).toBe(false)
    const futura = await firmarCobro('u1', 7, Date.now() + 5 * 60_000)
    expect(await cobroEsValido('u1', 7, futura)).toBe(false)
  })

  it('sin cobro o con una forma rara: no vale', async () => {
    expect(await cobroEsValido('u1', 7, undefined)).toBe(false)
    expect(await cobroEsValido('u1', 7, 'x')).toBe(false)
    expect(await cobroEsValido('u1', 7, { emitidoEn: Date.now() })).toBe(false)
  })
})
