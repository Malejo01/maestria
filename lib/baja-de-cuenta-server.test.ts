import { beforeEach, describe, expect, it, vi } from 'vitest'

/** EQE4 (H6) · Lo que el borrado conserva va en la misma transacción y antes de borrar a la persona. */
type Consulta = PromiseLike<unknown[]> & { texto: string; valores: unknown[] }
const m = vi.hoisted(() => ({ transaccion: [] as { texto: string; valores: unknown[] }[], con087: true, con088: true, usos: [] as unknown[], falla: null as unknown }))
vi.mock('@/lib/db', () => {
  const responder = (texto: string): unknown[] => {
    if (texto.includes('AS consumo_se_conserva')) return [{ consumo_se_conserva: m.con087, beneficios_se_conservan: m.con088 }]
    if (texto.startsWith('SELECT 1 FROM pagos')) return [{}]
    if (texto.includes('FROM autodidacta_usos')) {
      if (m.falla) throw m.falla
      return m.usos
    }
    return []
  }
  const sql = (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = partes.join('?').replace(/\s+/g, ' ').trim()
    // Como la de Neon: recién se ejecuta al esperarla.
    return { texto, valores, then: (si: (f: unknown[]) => unknown, no: (e: unknown) => unknown) => Promise.resolve().then(() => responder(texto)).then(si, no) } as Consulta
  }
  sql.transaction = async (consultas: Consulta[]) => { m.transaccion = consultas; return [] }
  return { sql }
})
vi.mock('@/lib/observability', () => ({ captureRouteFailure: () => {} }))

import { borrarCuenta } from './baja-de-cuenta-server'

const ana = { id: 'u1', email: 'ana@example.com', rol: 'ALUMNO' }
const donde = (texto: string) => m.transaccion.findIndex((c) => c.texto.includes(texto))

beforeEach(() => {
  m.transaccion = []
  m.con087 = true
  m.con088 = true
  m.falla = null
  m.usos = [{ compartido: '7', tipo: 'practica', creado_el: '2026-12-20T12:00:00.000Z' }]
})

describe('borrarCuenta', () => {
  it('guarda el consumo y el básico del mes antes de borrar a la persona', async () => {
    expect(await borrarCuenta(ana, false)).toEqual({ ok: true })
    const guarda = donde('INSERT INTO cuentas_borradas')
    expect(m.transaccion[guarda].valores).toContain(JSON.stringify([{ programa_compartido_id: 7, tipo: 'practica', creado_el: '2026-12-20T12:00:00.000Z' }]))
    const borra = donde('DELETE FROM users WHERE id = ?')
    expect(borra).toBe(m.transaccion.length - 1)
    expect(guarda).toBeLessThan(borra)
    expect(donde('UPDATE ai_usage_log SET user_id = NULL')).toBeGreaterThan(-1)
  })
  it('si no se puede leer el básico, la cuenta se borra igual', async () => {
    m.falla = new Error('caída')
    expect(await borrarCuenta(ana, false)).toEqual({ ok: true })
    expect(donde('INSERT INTO cuentas_borradas')).toBeGreaterThan(-1)
  })
  it('EQE5.1 · guarda los beneficios usados antes de borrar; sin la 088 no los nombra', async () => {
    await borrarCuenta(ana, false)
    const guarda = donde('INSERT INTO cuentas_borradas AS c (marca, beneficios)')
    expect(m.transaccion[guarda].valores).toContain('{"pago":true}')
    expect(guarda).toBeLessThan(donde('DELETE FROM users WHERE id = ?'))
    m.con088 = false
    await borrarCuenta(ana, false)
    expect(m.transaccion.some((c) => c.texto.includes('beneficios) VALUES'))).toBe(false)
  })
  it('sin la 087 se borra como antes, sin nombrar lo que no existe', async () => {
    m.con087 = false
    m.con088 = false
    expect(await borrarCuenta(ana, false)).toEqual({ ok: true })
    expect(m.transaccion.some((c) => /cuenta_borrada|cuentas_borradas/.test(c.texto))).toBe(false)
    expect(donde('DELETE FROM users WHERE id = ?')).toBeGreaterThan(-1)
  })
})
