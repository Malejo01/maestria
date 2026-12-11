/**
 * El texto suave (`text-texto-suave`) no llega a AA (4,5:1) sobre los fondos de estado (`bg-logrado-fondo` 4,39,
 * `bg-flojo-fondo` 4,45) ni sobre `bg-superficie-suave` (4,45): sobre ellos va `text-texto`. axe lo marcó en «Lo que
 * sabés» y en «Ningún tema en Flojo» (LS6, LS10, LS50). `bg-accion-tenue` (4,60) y `bg-superficie-tarjeta` (4,97) pasan y
 * no se marcan. Chequeo léxico, mismo enfoque que tests/sistema-de-diseno.test.ts: cubre el mismo `className` y los
 * hijos del elemento con el fondo (las líneas más indentadas que su apertura, en el JSX formateado). No cuenta
 * `hover:bg-…` ni otras variantes: solo el fondo base.
 */
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'

const RAIZ = join(__dirname, '..')
const FONDO_DE_ESTADO = /(?<![:\w-])bg-(?:[a-z]+-fondo|superficie-suave|secondary)\b/
const TEXTO_SUAVE = /text-texto-suave\b/

function archivosDe(ruta: string): string[] {
  const absoluta = join(RAIZ, ruta)
  if (statSync(absoluta).isFile()) return [ruta]
  return readdirSync(absoluta).flatMap((nombre) => archivosDe(join(ruta, nombre)))
}

const sangria = (linea: string) => (linea.match(/^\s*/) as RegExpMatchArray)[0].length

/** Líneas donde empieza un subárbol que NO hereda el fondo: lleva el suyo (tarjeta blanca) o se dibuja aparte (portal). */
const REINICIA = /(?<![:\w-])bg-(?:superficie-tarjeta|superficie-base|card)\b|<(?:Dialog|AlertDialog|Popover|DropdownMenu|Tooltip|Sheet)[A-Za-z]*\b/

/** Con la etiqueta de apertura en varias líneas (`<Card\n  className="…"`), el elemento empieza donde abre. */
function aperturaDe(lineas: string[], i: number): number {
  for (let k = i; k >= 0 && k >= i - 12; k--) if (/^\s*<[A-Za-z]/.test(lineas[k])) return k
  return i
}

/** Las cadenas entre comillas de una línea: en `a ? 'bg-x text-texto' : 'text-texto-suave'` cada rama es un elemento distinto. */
function cadenas(linea: string): string[] {
  return linea.match(/'[^']*'|"[^"]*"|`[^`]*`/g) ?? [linea]
}

/** «archivo:línea» de cada texto suave dentro de un elemento con fondo de estado. */
function textoSuaveSobreFondoDeEstado(codigo: string): number[] {
  const lineas = codigo.split(/\r?\n/)
  const halladas = new Set<number>()
  lineas.forEach((linea, i) => {
    if (!FONDO_DE_ESTADO.test(linea)) return
    if (cadenas(linea).some((c) => FONDO_DE_ESTADO.test(c) && TEXTO_SUAVE.test(c))) halladas.add(i + 1)
    // El fondo puede venir en una cadena de `cn(…)`, un ternario o un mapa (sin `className` en la línea): ahí solo cuenta
    // la misma cadena (`'bg-logrado-fondo … text-texto-suave'`); las líneas vecinas son otras ramas, no el mismo elemento.
    if (!/className/.test(linea)) return
    const base = sangria(lineas[aperturaDe(lineas, i)])
    // Un hijo con su propio fondo (tarjeta blanca) o en un portal (Dialog…) no hereda el de estado: se salta su subárbol.
    let saltarHasta: number | null = null
    for (let j = i + 1; j < lineas.length; j++) {
      if (lineas[j].trim() === '') continue
      // El `>` que cierra una apertura en varias líneas queda a la altura de `<Card`: no corta el elemento.
      if (/^\s*>/.test(lineas[j])) continue
      if (sangria(lineas[j]) <= base) break
      if (saltarHasta !== null) {
        if (sangria(lineas[j]) > saltarHasta) continue
        saltarHasta = null
      }
      if (REINICIA.test(lineas[j])) {
        saltarHasta = sangria(lineas[aperturaDe(lineas, j)])
        continue
      }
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

  it('también cubre la superficie suave, pero no el hover ni los fondos que pasan AA', () => {
    expect(textoSuaveSobreFondoDeEstado('<thead className="bg-superficie-suave">\n  <th className="text-texto-suave">x</th>\n</thead>')).toEqual([2])
    expect(textoSuaveSobreFondoDeEstado('<a className="hover:bg-superficie-suave">\n  <p className="text-texto-suave">x</p>\n</a>')).toEqual([])
    expect(textoSuaveSobreFondoDeEstado('<div className="bg-accion-tenue p-3">\n  <p className="text-texto-suave">x</p>\n</div>')).toEqual([])
  })

  it('una etiqueta de apertura en varias líneas (Card con className aparte) también cuenta', () => {
    const codigo = ['<Card', '  key={id}', '  className="p-4 bg-flojo-fondo/70"', '>', '  <p className="text-texto-suave">x</p>', '</Card>', '<p className="text-texto-suave">afuera</p>'].join('\n')
    expect(textoSuaveSobreFondoDeEstado(codigo)).toEqual([5])
  })

  it('un hijo con su propia tarjeta blanca, o un Dialog, no hereda el fondo de estado', () => {
    const li = ['<section className="bg-flojo-fondo">', '  <li className="bg-superficie-tarjeta p-3">', '    <p className="text-texto-suave">x</p>', '  </li>', '  <p className="text-texto-suave">y</p>', '</section>'].join('\n')
    expect(textoSuaveSobreFondoDeEstado(li)).toEqual([5])
    const dialogo = ['<section className="bg-flojo-fondo">', '  <Dialog open>', '    <p className="text-texto-suave">x</p>', '  </Dialog>', '</section>'].join('\n')
    expect(textoSuaveSobreFondoDeEstado(dialogo)).toEqual([])
  })

  it('ve el fondo y el texto suave en la misma cadena de un cn(), un ternario o un mapa, y no mezcla ramas vecinas', () => {
    expect(textoSuaveSobreFondoDeEstado("const C = { bien: 'bg-logrado-fondo text-texto-suave' }")).toEqual([1])
    expect(textoSuaveSobreFondoDeEstado("cn(\n  activa ? 'bg-secondary text-texto-suave' : 'x',\n)")).toEqual([2])
    expect(textoSuaveSobreFondoDeEstado("const C = {\n  bien: 'bg-logrado-fondo text-logrado',\n  poco: 'border bg-superficie-tarjeta text-texto-suave',\n}")).toEqual([])
  })

  it('ningún panel con fondo de estado usa texto suave', () => {
    const fuera: string[] = []
    for (const archivo of [...archivosDe('app'), ...archivosDe('components')]) {
      const ruta = archivo.replaceAll('\\', '/')
      if (!ruta.endsWith('.tsx') || ruta.includes('.test.') || ruta.startsWith('components/ui/')) continue
      for (const linea of textoSuaveSobreFondoDeEstado(leerFuente(join(RAIZ, archivo), 'utf8'))) fuera.push(`${ruta}:${linea}`)
    }
    expect(fuera, 'Sobre bg-*-fondo usá text-texto: text-texto-suave no llega a AA').toEqual([])
  })
})
