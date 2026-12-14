import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const sql = readFileSync(join(process.cwd(), 'scripts', '073-programa-alumno-unico.sql'), 'utf8')
const sentencias = sql
  .split(/;\s*\n/)
  .map((c) => c.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n').trim())
  .filter(Boolean)

describe('migración 073 (BR2b)', () => {
  it('es una sola sentencia, aditiva e idempotente: un índice único parcial', () => {
    expect(sentencias).toHaveLength(1)
    expect(sentencias[0]).toMatch(/^CREATE UNIQUE INDEX IF NOT EXISTS uq_teacher_programs_programa_alumno/)
    expect(sentencias[0]).toMatch(/ON teacher_programs \(user_id, programa_compartido_id\)/)
    expect(sentencias[0]).toMatch(/WHERE personal = TRUE AND status = 'active' AND programa_compartido_id IS NOT NULL/)
    expect(sentencias[0]).not.toMatch(/DROP|DELETE|UPDATE|ALTER/i)
  })
})
