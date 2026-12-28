import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Nota 22 de B (EQD8.2) · La vista de la coordinación no cuenta a la docente sumada a su propio curso: ni en alumnos, ni
 * en entregas, ni en quienes entregaron, ni en los temas (los de cada curso y los de la institución). Cuando la guardia de B
 * (`tests/duenia-no-es-alumna.test.ts`) llegue a esta rama, este archivo pasa a su lista con 5.
 */
describe('Nota 22 · la coordinación no cuenta a la dueña como alumna', () => {
  it('las cinco cuentas de vistaDeCoordinacion la dejan afuera', () => {
    const texto = readFileSync(join(process.cwd(), 'lib/instituciones-server.ts'), 'utf8')
    const vista = texto.slice(texto.indexOf('export async function vistaDeCoordinacion'), texto.indexOf('return armarVistaDeCoordinacion('))
    expect(vista.match(/\b(m|q)\.user_id <> c\.teacher_id/g)?.length ?? 0).toBe(5)
    expect(vista).toMatch(/m\.status = 'active' AND m\.user_id <> c\.teacher_id\) AS alumnos/)
  })
})
