import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { huellaDePregunta } from '@/lib/banco-huella'
import { motivoDeNoAptaParaElBanco } from '@/lib/programas-compartidos-banco'

type Fixture = { programa: string; unidad: string; temas: { tema: string; preguntas: Record<string, unknown>[] }[] }
const fixture = JSON.parse(readFileSync(join(process.cwd(), 'qa-fixtures', 'banco-demo', 'probabilidad.json'), 'utf8')) as Fixture

describe('COM2d · la siembra ficticia del banco (sin IA)', () => {
  it('es la unidad 1 de «Probabilidad y Estadística» del Instituto Demo, con sus dos temas', () => {
    expect(fixture.programa).toBe('demoprobab')
    expect(fixture.unidad).toBe('Estadística descriptiva')
    expect(fixture.temas.map((t) => t.tema)).toEqual(['Medidas de tendencia central', 'Medidas de dispersión'])
  })

  it('tiene 12 preguntas por tema y todas pasan `aptaParaElBanco` (BW0, validadores de tipo, aviso de clave)', () => {
    for (const { tema, preguntas } of fixture.temas) {
      expect(preguntas, tema).toHaveLength(12)
      for (const p of preguntas) expect(motivoDeNoAptaParaElBanco(p), String(p.question)).toBeNull()
    }
  })

  it('ninguna se repite (huella) y los enunciados son distintos', () => {
    const todas = fixture.temas.flatMap((t) => t.preguntas)
    expect(new Set(todas.map(huellaDePregunta)).size).toBe(todas.length)
    expect(new Set(todas.map((p) => String(p.question))).size).toBe(todas.length)
  })
})
