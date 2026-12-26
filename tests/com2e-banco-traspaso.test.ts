/**
 * COM2e · Test de fuente: los dos traspasos (entrar con Google y la unión de BS0b) nombran `banco_programa_servidas`, cada uno con su
 * INSERT ... ON CONFLICT DO NOTHING y su DELETE, y los dos preguntan por la válvula de la 080.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = path.resolve(__dirname, '..')
const leer = (f: string) => readFileSync(path.join(RAIZ, f), 'utf8')

describe('COM2e · el banco del programa sigue a la alumna', () => {
  it.each(['lib/destinatario-server.ts', 'lib/links-personales-server.ts'])('3 · %s nombra banco_programa_servidas con INSERT ... ON CONFLICT DO NOTHING y DELETE', (f) => {
    const t = leer(f)
    expect(t).toMatch(/INSERT INTO banco_programa_servidas/)
    expect(t).toMatch(/ON CONFLICT \(user_id, pregunta_id\) DO NOTHING/)
    expect(t).toMatch(/DELETE FROM banco_programa_servidas/)
    expect(t).toContain('tieneLa080')
  })
  it('el claim lee la válvula de la 080 junto a las otras', () => {
    expect(leer('lib/reclamar-invitado-server.ts')).toMatch(/tieneLa080\(\)/)
  })
})
