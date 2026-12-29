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
    expect(consultas.some((c) => c.texto.startsWith('UPDATE practicas_extra SET user_id = NULL'))).toBe(true)
    expect(consultas.some((c) => c.texto.includes('INSERT INTO cuentas_borradas'))).toBe(true)
    expect(JSON.stringify(consultas)).not.toContain('ana@example.com')
  })
  it('los usos del básico viajan con la marca; al volver no se pierden: los lee la materia del instituto', () => {
    const uso = { programa_compartido_id: 3, tipo: 'practica' as const, creado_el: '2026-12-20T12:00:00Z' }
    const consultas = consultasQueConservanElConsumo({ id: 'u1', email: 'a@x.com' }, ['u1'], [uso]) as unknown as Consulta[]
    const guarda = consultas.find((c) => c.texto.includes('INSERT INTO cuentas_borradas'))!
    expect(guarda.valores).toContain(JSON.stringify([uso]))
    expect(guarda.valores).toContain(true)
  })
  it('la 087 crea `cuentas_borradas` al final: a medias, la app sigue borrando como antes y no falla', () => {
    const ddl = readFileSync('scripts/087-consumo-de-cuentas-borradas.sql', 'utf8').replace(/--.*$/gm, '')
    const tabla = ddl.indexOf('CREATE TABLE IF NOT EXISTS cuentas_borradas')
    expect(tabla).toBeGreaterThan(0)
    expect(ddl.slice(tabla)).not.toMatch(/ALTER TABLE|CREATE INDEX/)
  })
  it('sin email no hay marca ni se guarda la prueba, y el consumo queda igual', () => {
    const consultas = conservar(null)
    expect(consultas.some((c) => c.texto.includes('INSERT INTO cuentas_borradas'))).toBe(false)
    expect(consultas[0].valores).toContain(null)
  })
})

describe('al volver', () => {
  it('busca por la marca y pasa lo que quedó a la cuenta nueva', async () => {
    await recuperarConsumoAlVolver('u2', 'ANA@example.com')
    const [consultas] = m.transacciones
    expect(consultas[0].valores).toEqual(['u2', marcaDeCuentaBorrada('ana@example.com')])
    expect(consultas.some((c) => c.texto.startsWith('UPDATE cuentas_borradas SET prueba_iniciada_el = NULL'))).toBe(true)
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
    expect(sql).not.toContain('ON DELETE CASCADE')
  })
})
