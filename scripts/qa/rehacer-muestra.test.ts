import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Question } from '../../lib/types'
import { NIVELES_DE_MUESTRA, PREGUNTAS_DE_MUESTRA } from '../../lib/muestra'
import {
  CONTEXTO,
  Gasto,
  costoUsd,
  elegirMejor,
  entornoDeLaGuardia,
  palabrasDeTuteo,
  problemasDeForma,
  reemplazarArreglo,
  renderizarPregunta,
  verificarSoloAnthropic,
  type Candidata,
} from './rehacer-muestra'

const q = PREGUNTAS_DE_MUESTRA.Primario[0]
const cand = (origen: 'vieja' | 'nueva', ok: boolean, problemas: string[] = []): Candidata => ({ origen, pregunta: q, veredicto: { ok, problemas, juzgada: true } })

describe('AM9 · elegirMejor', () => {
  it('si la nueva pasa, se queda la nueva', () => {
    expect(elegirMejor(cand('vieja', true), cand('nueva', true)).elegida.origen).toBe('nueva')
  })
  it('si la nueva no pasa y la vieja sí, se queda la vieja y lo anota', () => {
    const e = elegirMejor(cand('vieja', true), cand('nueva', false, ['doble respuesta']))
    expect(e.elegida.origen).toBe('vieja')
    expect(e.motivo).toContain('doble respuesta')
  })
  it('sin nueva, se queda la vieja', () => {
    expect(elegirMejor(cand('vieja', true), null).elegida.origen).toBe('vieja')
  })
  it('si ninguna pasa, gana la de menos problemas y el empate es de la vieja', () => {
    expect(elegirMejor(cand('vieja', false, ['a', 'b']), cand('nueva', false, ['a'])).elegida.origen).toBe('nueva')
    expect(elegirMejor(cand('vieja', false, ['a']), cand('nueva', false, ['a'])).elegida.origen).toBe('vieja')
  })
})

describe('AM9 · guardia de proveedor', () => {
  it('pasa si todo es de Anthropic', () => {
    expect(() => verificarSoloAnthropic([{ uso: 'pista', proveedor: 'anthropic', id: 'claude-haiku-5-5' }])).not.toThrow()
  })
  it('lanza si algún modelo es de Google y dice cuál', () => {
    expect(() =>
      verificarSoloAnthropic([
        { uso: 'pista', proveedor: 'anthropic', id: 'claude-haiku-5-5' },
        { uso: 'corregir', proveedor: 'google', id: 'gemini-2.5-flash' },
      ]),
    ).toThrow(/corregir → google\/gemini-2.5-flash/)
  })
  it('lanza si no se resolvió nada', () => {
    expect(() => verificarSoloAnthropic([])).toThrow()
  })
  it('el entorno fija Haiku en los usos, el juez de AJ (Opus 5) y apaga el respaldo', () => {
    const env = entornoDeLaGuardia(['pista', 'evaluar_calidad'])
    expect(env.MAESTRIA_MODELO_PISTA).toBe('anthropic/claude-haiku-5-5')
    expect(env.MAESTRIA_MODELO_EVALUAR_CALIDAD).toBe('anthropic/claude-opus-5')
    expect(env.MAESTRIA_MODELO_RESPALDO).toBe('ninguno')
  })
})

describe('AM9 · gasto y tope', () => {
  it('cuenta por proveedor y corta antes de pasarse', () => {
    const g = new Gasto(1)
    g.agregar('anthropic', 0.6)
    expect(g.entra(0.3)).toBe(true)
    g.agregar('anthropic', 0.3)
    expect(g.entra(0.3)).toBe(false)
    expect(g.desglose().anthropic).toBeCloseTo(0.9)
    expect(g.total).toBeCloseTo(0.9)
  })
  it('costoUsd usa el precio por millón', () => {
    expect(costoUsd({ input: 0.1, output: 0.5 }, { entrada: 1_000_000, salida: 1_000_000 })).toBeCloseTo(0.6)
  })
})

describe('AM9 · voseo y forma', () => {
  it('detecta el tuteo y deja pasar el voseo', () => {
    expect(palabrasDeTuteo('¿Cuánto tienes si calcula tú?')).toEqual(expect.arrayContaining(['tienes', 'tú']))
    expect(palabrasDeTuteo('Tenés 24 figuritas. Calculá cuántas le tocan.')).toEqual([])
  })
  it('las 15 de hoy tienen forma válida y contexto', () => {
    for (const n of NIVELES_DE_MUESTRA) {
      for (const p of PREGUNTAS_DE_MUESTRA[n]) {
        expect(problemasDeForma(p), p.id).toEqual([])
        expect(CONTEXTO[p.id], p.id).toBeDefined()
      }
    }
  })
  it('detecta opciones repetidas', () => {
    const mala = { ...q, options: ['1', '1', '2', '3'] } as Question
    expect(problemasDeForma(mala)).toContain('opciones repetidas')
  })
})

describe('AM9 · reescribir lib/muestra.ts', () => {
  const fuente = readFileSync(join(process.cwd(), 'lib/muestra.ts'), 'utf8')
  it('reescribir con las mismas preguntas conserva ids, orden y el resto del archivo', () => {
    let nuevo = fuente
    nuevo = reemplazarArreglo(nuevo, 'PRIMARIO', PREGUNTAS_DE_MUESTRA.Primario)
    nuevo = reemplazarArreglo(nuevo, 'SECUNDARIO', PREGUNTAS_DE_MUESTRA.Secundario)
    nuevo = reemplazarArreglo(nuevo, 'SUPERIOR', PREGUNTAS_DE_MUESTRA.Superior)
    const ids = (s: string) => [...s.matchAll(/id: '(muestra-[a-z]+-\d)'/g)].map((m) => m[1])
    expect(ids(nuevo)).toEqual(ids(fuente))
    expect(nuevo.split('const PRIMARIO')[0]).toBe(fuente.split('const PRIMARIO')[0])
    expect(nuevo).toContain('export const PREGUNTAS_DE_MUESTRA')
    // Independiente del contenido: la pregunta renderizada lleva su id y su enunciado.
    const q = PREGUNTAS_DE_MUESTRA.Superior[3]
    expect(renderizarPregunta(q)).toContain(`id: '${q.id}'`)
    expect(renderizarPregunta(q)).toContain(q.question.slice(0, 30))
  })
  it('escapa comillas simples', () => {
    expect(renderizarPregunta({ ...q, question: "¿Qué es l'eau? ¿Y esto otro más?" } as Question)).toContain("l\\'eau")
  })
})
