/** L62 · «En revisión»: un cupón en efectivo sin pagar no cuenta, y la consulta lleva tope. */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const consulta = /async function hayPagoEnRevision[\s\S]*?`([\s\S]*?)`/.exec(readFileSync('lib/planes-server.ts', 'utf8'))![1]

describe('hayPagoEnRevision', () => {
  it('excluye el cupón sin pagar, salvo que el pago esté para revisar', () => {
    expect(consulta).toContain("detalle ->> 'statusDetail' IS DISTINCT FROM 'pending_waiting_payment'")
    expect(consulta).toMatch(/detalle ->> 'revisar' IS NOT NULL OR detalle ->> 'statusDetail'/)
  })

  it('trae una sola fila, y primero la que no puede estar vencida', () => {
    expect(consulta).toMatch(/ORDER BY \(detalle ->> 'revisar' IS NOT NULL\) DESC, creado_el DESC\s+LIMIT 1/)
  })
})
