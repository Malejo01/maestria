/**
 * El texto suave (`text-texto-suave`, 4,5 a 5,0 sobre blanco) no llega a AA (4,5:1) sobre los fondos de estado
 * (`bg-logrado-fondo` 4,39, `bg-flojo-fondo` 4,45), sobre `bg-superficie-suave` (4,45) y queda al límite sobre
 * `bg-accion-tenue` (4,60: cualquier aclarado lo rompe): sobre ellos va `text-texto`. axe lo marcó en «Lo que sabés»
 * y en «Ningún tema en Flojo» (LS6, LS10, LS50). Chequeo léxico, mismo enfoque que tests/sistema-de-diseno.test.ts:
 * cubre el mismo `className` y los hijos del elemento con el fondo (las líneas más indentadas que su apertura, en el
 * JSX formateado). No cuenta `hover:bg-…` ni otras variantes: solo el fondo base.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = join(__dirname, '..')
const FONDO_DE_ESTADO = /(?<![:\w-])bg-(?:[a-z]+-fondo|superficie-suave)\b/
const TEXTO_SUAVE = /text-texto-suave\b/

function archivosDe(ruta: string): string[] {
  const absoluta = join(RAIZ, ruta)
  if (statSync(absoluta).isFile()) return [ruta]
  return readdirSync(absoluta).flatMap((nombre) => archivosDe(join(ruta, nombre)))
}

const sangria = (linea: string) => (linea.match(/^\s*/) as RegExpMatchArray)[0].length

/** «archivo:línea» de cada texto suave dentro de un elemento con fondo de estado. */
export function textoSuaveSobreFondoDeEstado(codigo: string): number[] {
  const lineas = codigo.split(/\r?\n/)
  const halladas = new Set<number>()
  lineas.forEach((linea, i) => {
    if (!FONDO_DE_ESTADO.test(linea) || !/className/.test(linea)) return
    if (TEXTO_SUAVE.test(linea)) halladas.add(i + 1)
    const base = sangria(linea)
    for (let j = i + 1; j < lineas.length; j++) {
      if (lineas[j].trim() === '') continue
      if (sangria(lineas[j]) <= base) break
      if (TEXTO_SUAVE.test(lineas[j])) halladas.add(j + 1)
    }
  })
  return [...halladas].sort((a, b) => a - b)
}

describe('contraste sobre los fondos de estado', () => {
  it('el detector ve el mismo elemento y el hijo', () => {
    expect(textoSuaveSobreFondoDeEstado('<p className="bg-flojo-fondo text-texto-suave">x</p>')).toEqual([1])
    expect(textoSuaveSobreFondoDeEstado('<div className="p-4 bg-logrado-fondo">\n  <p className="nota text-texto-suave">x</p>\n</div>')).toEqual([2])
    expect(textoSuaveSobreFondoDeEstado('<div className="bg-logrado-fondo">\n  <p className="text-texto">x</p>\n</div>\n<p className="text-texto-suave">y</p>')).toEqual([])
  })

  it('también cubre los fondos de acento y la superficie suave, pero no el hover', () => {
    expect(textoSuaveSobreFondoDeEstado('<div className="bg-accion-tenue p-3">\n  <p className="text-texto-suave">x</p>\n</div>')).toEqual([2])
    expect(textoSuaveSobreFondoDeEstado('<thead className="bg-superficie-suave">\n  <th className="text-texto-suave">x</th>\n</thead>')).toEqual([2])
    expect(textoSuaveSobreFondoDeEstado('<a className="hover:bg-superficie-suave">\n  <p className="text-texto-suave">x</p>\n</a>')).toEqual([])
  })

  it('ningún panel con fondo de estado usa texto suave', () => {
    const fuera: string[] = []
    for (const archivo of [...archivosDe('app'), ...archivosDe('components')]) {
      const ruta = archivo.replaceAll('\\', '/')
      if (!ruta.endsWith('.tsx') || ruta.includes('.test.') || ruta.startsWith('components/ui/')) continue
      for (const linea of textoSuaveSobreFondoDeEstado(readFileSync(join(RAIZ, archivo), 'utf8'))) fuera.push(`${ruta}:${linea}`)
    }
    expect(fuera, 'Sobre bg-*-fondo usá text-texto: text-texto-suave no llega a AA').toEqual([])
  })
})
