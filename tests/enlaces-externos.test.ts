/**
 * LS450 · Los enlaces que abren otra pestaña pasan por `EnlaceExterno` (rel, aviso para el lector de pantalla e ícono del sistema):
 * `target="_blank"` solo aparece en ese componente. Y ningún enlace se llama «acá», «aquí» o «click»: el texto dice a dónde va.
 */
import { readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import ts from 'typescript'
import { leerFuente, veredictos } from './lib/fuente'

const RAIZ = join(__dirname, '..')
const CENTRAL = 'components/sistema/enlace-externo.tsx'
/** Filtro previo: sin `target=` ni texto de enlace dudoso no hay nada que mirar. */
const PISTAS = /_blank|ac[aá]|aqu[ií]|clic|ver\s+m[aá]s/i
const yaBienBlank = veredictos('enlaces-blank', __filename)
const yaBienTextos = veredictos('enlaces-textos', __filename)
const ENLACES = new Set(['a', 'Link', 'EnlaceExterno'])
const MAL_TEXTO = /^\s*(ac[aá]|aqu[ií]|click|clic|hac[eé] (click|clic)( ac[aá]| aqu[ií])?|click aqu[ií]|ver m[aá]s)\s*\.?\s*$/i

function archivos(dir: string, salida: string[] = []): string[] {
  for (const nombre of readdirSync(dir)) {
    if (nombre === 'node_modules' || nombre.startsWith('.')) continue
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) archivos(ruta, salida)
    else if (/\.tsx?$/.test(nombre) && !/\.(test|spec)\.tsx?$/.test(nombre)) salida.push(ruta)
  }
  return salida
}

/** Dónde aparece `target="_blank"` (en JSX o en un objeto) y los enlaces cuyo texto es «acá», «aquí» o «click». */
export function problemasDeEnlaces(texto: string, nombre = 'x.tsx'): { blank: string[]; textos: string[] } {
  const fuente = ts.createSourceFile(nombre, texto, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const blank: string[] = []
  const textos: string[] = []
  const linea = (n: ts.Node) => fuente.getLineAndCharacterOfPosition(n.getStart(fuente)).line + 1
  const visitar = (nodo: ts.Node) => {
    if (ts.isStringLiteralLike(nodo) && nodo.text === '_blank') blank.push(`_blank:${linea(nodo)}`)
    if (ts.isJsxElement(nodo) && ENLACES.has(nodo.openingElement.tagName.getText(fuente))) {
      const dicho = nodo.children.filter(ts.isJsxText).map((t) => t.text).join('')
      const hayOtros = nodo.children.some((c) => !ts.isJsxText(c))
      if (!hayOtros && MAL_TEXTO.test(dicho)) textos.push(`«${dicho.trim()}»:${linea(nodo)}`)
    }
    ts.forEachChild(nodo, visitar)
  }
  visitar(fuente)
  return { blank, textos }
}

describe('enlaces externos · LS450', () => {
  it('detecta un target _blank suelto y un enlace «acá»', () => {
    expect(problemasDeEnlaces('const a = <a href="x" target="_blank">Ayuda</a>').blank).toEqual(['_blank:1'])
    expect(problemasDeEnlaces('const a = <a href="x">acá</a>').textos).toEqual(['«acá»:1'])
    expect(problemasDeEnlaces('const a = <Link href="x">Click aquí</Link>').textos).toEqual(['«Click aquí»:1'])
    expect(problemasDeEnlaces('const a = <a href="x">Ver las ayudas</a>')).toEqual({ blank: [], textos: [] })
  })

  it('target="_blank" solo está en EnlaceExterno, y ahí lleva rel="noopener noreferrer"', () => {
    const suelto: Record<string, string[]> = {}
    for (const carpeta of ['app', 'components', 'lib', 'hooks']) {
      for (const ruta of archivos(join(RAIZ, carpeta))) {
        const rel = relative(RAIZ, ruta).replace(/\\/g, '/')
        if (rel === CENTRAL) continue
        const firma = yaBienBlank.medir(rel)
        if (yaBienBlank.pasoYa(rel, firma)) continue
        const texto = leerFuente(ruta)
        const blank = PISTAS.test(texto) ? problemasDeEnlaces(texto, rel).blank : []
        if (blank.length > 0) suelto[rel] = blank
        else yaBienBlank.anotar(rel, firma)
      }
    }
    expect(suelto).toEqual({})
    const central = leerFuente(join(RAIZ, CENTRAL))
    expect(central).toContain('target="_blank"')
    expect(central).toContain('rel="noopener noreferrer"')
    expect(central).toContain('ENLACE_EXTERNO')
  })

  it('ningún enlace se llama «acá», «aquí» o «click»', () => {
    const mal: Record<string, string[]> = {}
    for (const carpeta of ['app', 'components']) {
      for (const ruta of archivos(join(RAIZ, carpeta))) {
        const rel = relative(RAIZ, ruta).replace(/\\/g, '/')
        const firma = yaBienTextos.medir(rel)
        if (yaBienTextos.pasoYa(rel, firma)) continue
        const texto = leerFuente(ruta)
        const textos = PISTAS.test(texto) ? problemasDeEnlaces(texto, rel).textos : []
        if (textos.length > 0) mal[rel] = textos
        else yaBienTextos.anotar(rel, firma)
      }
    }
    expect(mal).toEqual({})
  })
})
