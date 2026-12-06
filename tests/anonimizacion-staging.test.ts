import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/** AQ6 · La anonimización cubre a los alumnos agregados por nombre y las fichas (AF5). */
describe('scripts/anonymize-staging.ts', () => {
  const fuente = readFileSync('scripts/anonymize-staging.ts', 'utf8')
  it('reemplaza classroom_invitations.nombre y limpia el contacto de las fichas', () => {
    expect(fuente).toMatch(/UPDATE classroom_invitations\s+SET nombre/)
    expect(fuente).toMatch(/UPDATE fichas_alumno\s+SET contacto = NULL, responsable = NULL/)
  })
  it('sigue cerrando con markEnvironment (la regla de «sin emails reales» no se toca)', () => {
    expect(fuente).toContain("markEnvironment(target, 'staging'")
  })
})
