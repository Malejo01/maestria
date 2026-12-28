import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/** EQE4 (H6) · El consumo de una cuenta borrada queda sin la persona, y quien vuelve no recupera la prueba ni los cupos. */
const m = vi.hoisted(() => ({ transacciones: [] as { texto: string; valores: unknown[] }[][], error: null as unknown, avisos: 0 }))
vi.mock('@/lib/db', () => {
  const sql = (partes: TemplateStringsArray, ...valores: unknown[]) => ({ texto: partes.join('?').replace(/\s+/g, ' ').trim(), valores })
  sql.transaction = async (consultas: { texto: string; valores: unknown[] }[]) => {
    if (m.error) throw m.error
    m.transacciones.push(consultas)
    return []
  }
  return { sql }
})
vi.mock('@/lib/observability', () => ({ captureRouteFailure: () => { m.avisos++ } }))

import { consultasQueConservanElConsumo, marcaDeCuentaBorrada, recuperarConsumoAlVolver } from './consumo-de-cuentas-borradas-server'

type Consulta = { texto: string; valores: unknown[] }
const conservar = (email: string | null) => consultasQueConservanElConsumo({ id: 'u1', email }, ['u1', 'g1']) as unknown as Consulta[]

beforeEach(() => {
  m.transacciones = []
  m.error = null
  m.avisos = 0
})

describe('la marca', () => {
  it('es la misma para el mismo email, con otras mayúsculas o espacios, y otra con otro secreto', () => {
    expect(marcaDeCuentaBorrada(' Ana@Example.com ', 's')).toBe(marcaDeCuentaBorrada('ana@example.com', 's'))
    expect(marcaDeCuentaBorrada('ana@example.com', 's')).not.toBe(marcaDeCuentaBorrada('ana@example.com', 'otro'))
  })
  it('no lleva el email', () => expect(marcaDeCuentaBorrada('ana@example.com', 's')).toMatch(/^[0-9a-f]{64}$/))
})

describe('al borrar', () => {
  it('desprende las filas de la cuenta y de sus invitados sin guardar el email', () => {
    const consultas = conservar('ana@example.com')
    expect(consultas[0].texto).toContain('SET user_id = NULL')
    expect(consultas[0].valores).toContainEqual(['u1', 'g1'])
    expect(consultas).toHaveLength(3)
    expect(JSON.stringify(consultas)).not.toContain('ana@example.com')
  })
  it('sin email no hay marca ni se guarda la prueba, y el consumo queda igual', () => {
    const consultas = conservar(null)
    expect(consultas).toHaveLength(2)
    expect(consultas[0].valores).toContain(null)
  })
})

describe('al volver', () => {
  it('busca por la marca y pasa lo que quedó a la cuenta nueva', async () => {
    await recuperarConsumoAlVolver('u2', 'ANA@example.com')
    const [consultas] = m.transacciones
    expect(consultas[0].valores).toEqual(['u2', marcaDeCuentaBorrada('ana@example.com')])
    expect(consultas[2].texto).toContain('DELETE FROM cuentas_borradas')
  })
  it.each(['42P01', '42703'])('sin la 087 (%s) no pasa nada y no avisa', async (code) => {
    m.error = Object.assign(new Error('falta'), { code })
    await expect(recuperarConsumoAlVolver('u2', 'a@x.com')).resolves.toBeUndefined()
    expect(m.avisos).toBe(0)
  })
  it('otra falla se avisa y no impide entrar', async () => {
    m.error = new Error('caída')
    await expect(recuperarConsumoAlVolver('u2', 'a@x.com')).resolves.toBeUndefined()
    expect(m.avisos).toBe(1)
  })
})

describe('087', () => {
  const sql = readFileSync(join(process.cwd(), 'scripts/087-consumo-de-cuentas-borradas.sql'), 'utf8').split('\n').filter((l) => !l.startsWith('--')).join('\n')
  it('saca la clave con el nombre de la 015 y con el nuevo: la vieja, con CASCADE, seguiría borrando el consumo', () => {
    expect(sql).toContain('DROP CONSTRAINT IF EXISTS ai_generation_log_user_id_fkey')
    expect(sql).toContain('DROP CONSTRAINT IF EXISTS ai_usage_log_user_id_fkey')
    expect(sql).toMatch(/REFERENCES users\(id\) ON DELETE SET NULL/)
  })
})
