import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L62-6 · El rótulo «¿Para quién es?» de las invitaciones (094), con la válvula. */
const { sql } = vi.hoisted(() => ({ sql: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { hashDelToken } from './instituciones'

import { LARGO_MAXIMO_PARA_QUIEN, leerParaQuien } from './rotulo-de-invitacion'
import { borrarParaQuienDeLaUsada, guardarParaQuien, rotulosDeInvitaciones } from './rotulo-de-invitacion-server'

const sinColumna = Object.assign(new Error('column "para_quien" does not exist'), { code: '42703' })
beforeEach(() => void sql.mockReset())

describe('L62-6 · leerParaQuien', () => {
  it('es opcional y se recorta', () => {
    expect(leerParaQuien(null)).toEqual({ ok: true, valor: null })
    expect(leerParaQuien({ paraQuien: '   ' })).toEqual({ ok: true, valor: null })
    expect(leerParaQuien({ paraQuien: '  Prof. de Álgebra ' })).toEqual({ ok: true, valor: 'Prof. de Álgebra' })
  })

  it('largo, controles o tipo que no es texto: se rechaza', () => {
    for (const paraQuien of ['a'.repeat(LARGO_MAXIMO_PARA_QUIEN + 1), 'a\nb', 7]) {
      expect(leerParaQuien({ paraQuien }).ok).toBe(false)
    }
  })
})

describe('L62-6 · en la base', () => {
  it('guarda solo en una invitación sin usar de ese instituto', async () => {
    sql.mockResolvedValue([])
    await guardarParaQuien(3, 9, 'Ana')
    const [partes, ...valores] = sql.mock.calls[0]
    expect((partes as string[]).join('?')).toContain('usada_el IS NULL')
    expect(valores).toEqual(['Ana', 9, 3])
  })

  it('lee los rótulos por id', async () => {
    sql.mockResolvedValue([{ id: '9', para_quien: 'Ana' }, { id: 10, para_quien: null }])
    expect(await rotulosDeInvitaciones(3)).toEqual({ 9: 'Ana' })
  })

  it('sin la 094: no hay rótulos (null) y guardar no rompe', async () => {
    sql.mockRejectedValue(sinColumna)
    expect(await rotulosDeInvitaciones(3)).toBeNull()
    await expect(guardarParaQuien(3, 9, 'Ana')).resolves.toBeUndefined()
  })

  it('la 094 es una sola columna, aditiva e idempotente, con su runner', () => {
    const ejecutable = readFileSync('scripts/094-rotulo-de-invitacion.sql', 'utf8').replace(/--.*$/gm, '').trim()
    expect(ejecutable).toMatch(/^ALTER TABLE invitaciones_institucion ADD COLUMN IF NOT EXISTS para_quien TEXT[^;]*;$/)
    const runner = readFileSync('scripts/run-migration-094.ts', 'utf8')
    expect(runner).toContain('resolveDbTarget')
    expect(runner).toContain("recordMigration(sql, '094')")
  })
})

describe('L62-6 · el rótulo no sobrevive a la invitación', () => {
  const texto = (n: number) => (sql.mock.calls[n][0] as string[]).join('?')

  it('al leer, borra el de las usadas y las vencidas antes de devolver', async () => {
    sql.mockResolvedValue([])
    await rotulosDeInvitaciones(3)
    expect(texto(0)).toContain('SET para_quien = NULL')
    expect(texto(0)).toMatch(/usada_el IS NOT NULL OR vence_el <= NOW\(\)/)
    expect(sql.mock.calls[0].slice(1)).toEqual([3])
  })

  it('al aceptarse, lo borra por el hash del token', async () => {
    sql.mockResolvedValue([])
    await borrarParaQuienDeLaUsada('tok')
    expect(texto(0)).toContain('SET para_quien = NULL')
    expect(texto(0)).toContain('usada_el IS NOT NULL')
    expect(sql.mock.calls[0].slice(1)).toEqual([hashDelToken('tok')])
  })

  it('sin la 094 no rompe la aceptación', async () => {
    sql.mockRejectedValue(sinColumna)
    await expect(borrarParaQuienDeLaUsada('hash')).resolves.toBeUndefined()
  })

  it('aceptar llama al borrado; revocar borra la fila entera', () => {
    expect(readFileSync('app/api/teacher/institucion/unirse/route.ts', 'utf8')).toContain('await borrarParaQuienDeLaUsada(token)')
    for (const archivo of ['lib/instituciones-server.ts', 'lib/instituciones-admin-server.ts']) {
      expect(readFileSync(archivo, 'utf8')).toContain('DELETE FROM invitaciones_institucion')
    }
  })
})
