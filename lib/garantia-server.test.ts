import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS334 · Los candidatos a la garantía: pagos aprobados de planes docentes de los últimos 14 días, sin práctica de alumnos desde el pago. */
const m = vi.hoisted(() => ({ filas: [] as Record<string, unknown>[], textos: [] as string[], error: null as unknown }))
vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (partes: TemplateStringsArray) => {
    m.textos.push(partes.join('?').replace(/\s+/g, ' '))
    if (m.error) throw m.error
    return m.filas
  }),
}))

import { candidatosALaGarantia } from './garantia-server'

const AHORA = new Date('2026-12-10T12:00:00Z')
const fila = (id: number, acreditado: string, practicas: number, extra: Record<string, unknown> = {}) => ({
  id, monto: '15000', acreditado_el: acreditado, mp_payment_id: 123, name: 'Docente Ficticia', email: 'doc@staging.invalid', practicas, ...extra,
})

beforeEach(() => {
  m.filas = []
  m.textos = []
  m.error = null
})

describe('candidatosALaGarantia', () => {
  it('devuelve solo los que no tuvieron práctica, con los campos ya tipados', async () => {
    m.filas = [fila(1, '2026-12-05T12:00:00Z', 0), fila(2, '2026-12-06T12:00:00Z', 3)]
    expect(await candidatosALaGarantia(AHORA)).toEqual([
      { pagoId: 1, docente: 'Docente Ficticia', email: 'doc@staging.invalid', monto: 15000, acreditadoEl: '2026-12-05T12:00:00.000Z', mpPaymentId: '123', practicasDesdeElPago: 0 },
    ])
  })

  it('un pago de más de 14 días ya no es candidato, aunque no haya práctica', async () => {
    m.filas = [fila(1, '2026-11-20T12:00:00Z', 0)]
    expect(await candidatosALaGarantia(AHORA)).toEqual([])
  })

  it('campos vacíos: nombre «», email null y mpPaymentId null', async () => {
    m.filas = [fila(1, '2026-12-09T12:00:00Z', 0, { name: null, email: null, mp_payment_id: null })]
    expect((await candidatosALaGarantia(AHORA))[0]).toMatchObject({ docente: '', email: null, mpPaymentId: null })
  })

  it('la consulta pide solo pagos aprobados de planes docentes y no cuenta al propio docente ni los grupos de ejemplo', async () => {
    await candidatosALaGarantia(AHORA)
    expect(m.textos[0]).toMatch(/p\.estado = 'aprobado'/)
    expect(m.textos[0]).toMatch(/p\.plan IN \('particular', 'aula'\)/)
    expect(m.textos[0]).toMatch(/att\.user_id <> p\.user_id/)
    expect(m.textos[0]).toMatch(/'ejemplo'/)
  })

  it('sin la tabla de pagos (039) lanza: quien llama lo muestra como «sin dato»', async () => {
    m.error = Object.assign(new Error('relation "pagos" does not exist'), { code: '42P01' })
    await expect(candidatosALaGarantia(AHORA)).rejects.toThrow('pagos')
  })
})
