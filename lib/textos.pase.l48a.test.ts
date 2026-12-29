import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { AUTODIDACTA } from './textos'

/** L48-2 (J1) · Los tres textos del pase quedaron aprobados: sin marca de Borrador y sin prometer «todo hasta tu examen». */
describe('L48-2 · paseExplicado', () => {
  it('sin marca de Borrador', () => {
    const fuente = readFileSync('lib/textos.ts', 'utf8').replace(/\r\n/g, '\n')
    const comentario = fuente.slice(0, fuente.indexOf('  paseExplicado: {')).trimEnd().split('\n').at(-1)!
    expect(comentario).toContain('J1')
    expect(comentario).not.toContain('Borrador')
  })
  it('los tres casos dicen hasta cuándo vale, sin «todo hasta tu examen»', () => {
    const { conFecha, sinFecha, elDiaDelExamen } = AUTODIDACTA.paseExplicado
    expect(conFecha).toContain('hasta 7 días después de tu examen')
    expect(sinFecha).toContain('por 7 días')
    expect(elDiaDelExamen).toContain('por 7 días')
    for (const texto of [conFecha, sinFecha, elDiaDelExamen]) expect(texto).not.toMatch(/todo hasta/i)
  })
})
