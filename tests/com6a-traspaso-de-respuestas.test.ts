/**
 * COM6a · Test de fuente: los dos traspasos (entrar con Google y la unión de BS0b) nombran `resultados_de_examen`, cada uno con su
 * INSERT ... ON CONFLICT DO NOTHING y su DELETE, y todos preguntan por la válvula de la 082.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = path.resolve(__dirname, '..')
const leer = (f: string) => readFileSync(path.join(RAIZ, f), 'utf8')

describe('COM6a · las respuestas de «¿Cómo te fue?» siguen a la persona', () => {
  it.each(['lib/destinatario-server.ts', 'lib/links-personales-server.ts'])('%s nombra resultados_de_examen con INSERT ... ON CONFLICT DO NOTHING y DELETE', (f) => {
    const t = leer(f)
    expect(t).toMatch(/INSERT INTO resultados_de_examen/)
    expect(t).toMatch(/ON CONFLICT \(user_id, materia_id, turno\) DO NOTHING/)
    expect(t).toMatch(/DELETE FROM resultados_de_examen/)
    expect(t).toContain('tieneLa082')
  })
  it('el claim lee la válvula de la 082 junto a las otras', () => {
    expect(leer('lib/reclamar-invitado-server.ts')).toMatch(/tieneLa082\(\)/)
  })
})
