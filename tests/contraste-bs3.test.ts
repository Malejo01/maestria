/**
 * BS3 · Modo oscuro (decisión 3 del 12/12). Contraste WCAG de los pares de tokens de `app/tokens.css`, en claro y en oscuro:
 * texto/fondo 4,5:1, `borde-control` y foco 3:1. Y que el CSS sea el generado desde `tokens.json`.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { contraste, TEMAS, TOKENS } from './lib/contraste'

const razon = (tema: 'claro' | 'oscuro', a: string, b: string) => contraste(TOKENS[tema][a]!, TOKENS[tema][b]!)
const SUPERFICIES = ['superficie-base', 'superficie-tarjeta', 'superficie-suave'] as const

describe('BS3 · borde-control y acento oscuro', () => {
  for (const tema of TEMAS) {
    it(`${tema}: borde-control llega a 3:1 contra base, tarjeta y suave`, () => {
      for (const f of SUPERFICIES) expect(razon(tema, 'borde-control', f), f).toBeGreaterThanOrEqual(3)
    })
    it(`${tema}: el foco llega a 3:1 contra las superficies`, () => {
      for (const f of SUPERFICIES) expect(razon(tema, 'foco', f), f).toBeGreaterThanOrEqual(3)
    })
    it(`${tema}: texto y texto-suave llegan a 4,5:1 sobre base y tarjeta; el botón principal también`, () => {
      for (const t of ['texto', 'texto-suave', 'accion']) for (const f of ['superficie-base', 'superficie-tarjeta']) expect(razon(tema, t, f), `${t}/${f}`).toBeGreaterThanOrEqual(4.5)
      expect(razon(tema, 'texto-sobre-accion', 'accion')).toBeGreaterThanOrEqual(4.5)
    })
  }

  it('--accion en oscuro es #6a8dff y llega a 4,5:1 sobre superficie-suave', () => {
    expect(TOKENS.oscuro['accion']).toBe('#6a8dff')
    expect(razon('oscuro', 'accion', 'superficie-suave')).toBeGreaterThanOrEqual(4.5)
  })

  it('borde-control es más oscuro que borde-fuerte en claro y más claro en oscuro (se nota más)', () => {
    expect(razon('claro', 'borde-control', 'superficie-tarjeta')).toBeGreaterThan(razon('claro', 'borde-fuerte', 'superficie-tarjeta'))
    expect(razon('oscuro', 'borde-control', 'superficie-tarjeta')).toBeGreaterThan(razon('oscuro', 'borde-fuerte', 'superficie-tarjeta'))
  })
})

describe('BS3 · tokens.css es el generado desde tokens.json', () => {
  it('tokens.json declara borde-control y app/tokens.css lo trae en los dos temas', () => {
    const json = JSON.parse(readFileSync(join(__dirname, '..', 'design-reference/sistema/tokens.json'), 'utf8'))
    const t = json.color.tokens.find((x: { name: string }) => x.name === 'borde-control')
    expect(t).toBeTruthy()
    for (const tema of TEMAS) expect(TOKENS[tema]['borde-control']).toBe(t.value[tema])
  })
  it('app/tokens.css y la copia de design-reference son iguales', () => {
    const a = readFileSync(join(__dirname, '..', 'app/tokens.css'), 'utf8').replace(/\r\n/g, '\n')
    const b = readFileSync(join(__dirname, '..', 'design-reference/sistema/tokens.css'), 'utf8').replace(/\r\n/g, '\n')
    expect(a).toBe(b)
  })
})
