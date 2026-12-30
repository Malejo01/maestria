import { readFileSync } from 'node:fs'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

/** L62-4 · El modo de solo lectura: con él, ninguna consulta de lib/db sale fuera de una transacción READ ONLY. */
const h = vi.hoisted(() => {
  const sueltas: string[] = []
  const lotes: { textos: string[]; opciones: unknown }[] = []
  const consulta = (texto: string) => ({
    texto,
    then(ok: (v: unknown) => unknown) {
      sueltas.push(texto)
      return Promise.resolve([texto]).then(ok)
    },
  })
  const conexion = Object.assign((partes: TemplateStringsArray) => consulta(partes.join('?')), {
    query: (texto: string) => consulta(texto),
    transaction: async (consultas: { texto: string }[], opciones?: unknown) => {
      lotes.push({ textos: consultas.map((c) => c.texto), opciones })
      return consultas.map((c) => [c.texto])
    },
  })
  return { sueltas, lotes, conexion }
})
vi.mock('@neondatabase/serverless', () => ({ neon: () => h.conexion }))

import { prenderSoloLectura, sql } from './db'

beforeAll(() => {
  process.env.DATABASE_URL ??= 'postgres://u:p@localhost/x'
})
beforeEach(() => {
  h.sueltas.length = 0
  h.lotes.length = 0
})

// El orden importa: el modo no se apaga.
describe('prenderSoloLectura', () => {
  it('sin pedirlo, todo sale como siempre', async () => {
    await sql`SELECT 1`
    expect(h.sueltas).toEqual(['SELECT 1'])
    expect(h.lotes).toEqual([])
  })
  it('pedido, cada consulta va sola en una transacción READ ONLY', async () => {
    prenderSoloLectura()
    expect(await sql`SELECT 2`).toEqual(['SELECT 2'])
    expect(await sql.query('SELECT 3')).toEqual(['SELECT 3'])
    await sql`SELECT 4`.catch(() => {})
    expect(h.sueltas).toEqual([])
    expect(h.lotes.map((l) => l.opciones)).toEqual([{ readOnly: true }, { readOnly: true }, { readOnly: true }])
  })
  it('una transacción que pide escribir sale igual READ ONLY', async () => {
    await sql.transaction([sql`SELECT 5`, sql`SELECT 6`], { readOnly: false })
    expect(h.lotes).toEqual([{ textos: ['SELECT 5', 'SELECT 6'], opciones: { readOnly: true } }])
  })
})

describe('el resumen de los lunes', () => {
  const script = readFileSync('scripts/qa/resumen-del-lunes.ts', 'utf8')
  it('prende el modo antes de la primera consulta y no usa otro cliente', () => {
    expect(script).toContain('prenderSoloLectura()')
    expect(script.indexOf('prenderSoloLectura()')).toBeLessThan(script.indexOf('docentesConHitos()'))
    expect(script).not.toMatch(/target\.sql|neon\(/)
  })
})
