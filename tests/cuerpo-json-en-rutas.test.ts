import { describe, expect, it } from 'vitest'
import { readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { leerFuente } from './lib/fuente'

/**
 * Un cuerpo que no es JSON tiene que dar 400, no 500. `await req.json()` a
 * secas tira con un cuerpo vacío o roto; dentro de un `try` cae en el catch
 * general y responde 500, a veces después de abrir uso de IA. Las rutas leen el
 * cuerpo con `leerCuerpoJson(req)` (lib/cuerpo-json.ts) o con `.catch(...)`.
 */

const RAIZ = join(__dirname, '..')

/** Rutas que leen el cuerpo a secas a propósito. Esta lista sólo se achica. */
const EXCEPCIONES: Record<string, string> = {
  'app/api/avisos-mail/baja/route.ts':
    'El one-click del mail manda un formulario, no JSON: el catch propio lo toma como la baja común.',
}

function rutas(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) return rutas(p)
    return n === 'route.ts' ? [p] : []
  })
}

/** Las líneas donde se lee el cuerpo sin `.catch(` al lado. */
export function lecturasSinCatch(fuente: string): number[] {
  const malas: number[] = []
  fuente.split('\n').forEach((linea, i) => {
    const sinComentario = linea.replace(/\/\/.*$/, '')
    for (const m of sinComentario.matchAll(/\b(?:req|request)\.json\(\)(?!\s*\.catch\()/g)) {
      void m
      malas.push(i + 1)
    }
  })
  return malas
}

describe('lecturasSinCatch', () => {
  it('detecta la lectura a secas', () => {
    expect(lecturasSinCatch('const b = await req.json()\n')).toEqual([1])
    expect(lecturasSinCatch('const { a } = await request.json()')).toEqual([1])
  })
  it('acepta la lectura con catch y la que está en un comentario', () => {
    expect(lecturasSinCatch('const b = await req.json().catch(() => null)')).toEqual([])
    expect(lecturasSinCatch('// antes: await req.json()')).toEqual([])
  })
})

describe('cuerpo de los pedidos', () => {
  const todas = rutas(join(RAIZ, 'app', 'api')).map((p) => relative(RAIZ, p).replace(/\\/g, '/'))

  it('ninguna ruta lee el cuerpo a secas (salvo las de la lista)', () => {
    const malas = todas
      .filter((r) => !(r in EXCEPCIONES))
      .flatMap((r) => lecturasSinCatch(leerFuente(join(RAIZ, r))).map((l) => `${r}:${l}`))
    expect(malas).toEqual([])
  })

  it('cada excepción existe y sigue leyendo a secas', () => {
    for (const r of Object.keys(EXCEPCIONES)) {
      expect(todas, r).toContain(r)
      expect(lecturasSinCatch(leerFuente(join(RAIZ, r))).length, `${r} ya no lo necesita: sacala de la lista`).toBeGreaterThan(0)
    }
  })
})
