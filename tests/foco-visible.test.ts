import { readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'

/**
 * LS137 · Quien navega con teclado tiene que ver dónde está el foco. `globals.css` ya da a TODO `:focus-visible` el anillo del
 * sistema (`outline: 2px solid var(--foco)`); la única forma de perderlo es escribir `outline-none` (o `focus:outline-none`)
 * en un elemento que se enfoca con el teclado y no ponerle algo que lo reemplace.
 *
 * Esta guardia lee `app/` y `components/` (sin `components/ui/`, que es lo vendoreado, ni los tests) con el parser de
 * TypeScript. En cada elemento JSX cuyo `className` (en un string, una plantilla o un `cn(…)`) lleva un `outline-none`, pide
 * UNA de estas tres cosas en ese mismo elemento:
 *   - un reemplazo: `focus-visible:outline-…`, o un anillo (`focus-visible:ring-…`, `focus:ring-…`, `peer-…`) SIN opacidad: un `ring-…/40`
 *     como único indicador no cuenta (LS137b: se ve poco; el anillo del sistema contrasta);
 *   - `tabIndex={-1}`: se enfoca solo por código (un título al que se lleva el foco), no es una parada del teclado;
 *   - estar en la lista de excepciones de abajo, con su motivo.
 * Cuenta como quitar el anillo `outline-none` y sus equivalentes de Tailwind 4 (`outline-hidden`, `outline-0`, `outline-transparent`):
 *   en la capa `utilities` pisan al `:focus-visible` de `@layer base`.
 * Límites: no mira `className` armados en una variable fuera del elemento, ni hojas de estilo, ni `classList.add(...)` (p. ej. el
 *   título de `bienvenida.tsx`, que se enfoca por código), ni `ring-0`.
 */

const SIN_ANILLO = /(^|[\s:])(?:focus(?:-visible)?:)?outline-(?:none|hidden|0|transparent)(?=$|\s)/
/** Un anillo que no es un `outline`: `focus-visible:ring-…`, `focus:ring-…` o con `peer-`. */
const ANILLO = /^(?:peer-)?focus(?:-visible)?:ring(?:-|$)/
/** El reemplazo bueno: un `outline` en `:focus-visible`. */
const CONTORNO = /^(?:peer-)?focus-visible:outline(?:-|$)/
/** Un color con opacidad, `ring-primary/40` o `ring-[var(--x)]/40`: se ve poco contra el fondo (el indicador tiene que contrastar). */
const CON_OPACIDAD = /\/\d+\]?$/

/**
 * ¿Esta lista de clases reemplaza al anillo del sistema por otro que se ve? Un `outline` de `:focus-visible` sí. Un `ring-…` también, salvo que
 * alguno de sus colores lleve opacidad (`ring-…/40`): ese no cuenta, aunque haya otro `ring-2` al lado.
 */
function tieneReemplazo(clases: string): boolean {
  const fichas = clases.split(/\s+/)
  if (fichas.some((c) => CONTORNO.test(c))) return true
  const anillos = fichas.filter((c) => ANILLO.test(c))
  return anillos.length > 0 && !anillos.some((c) => CON_OPACIDAD.test(c))
}

export type SinAnillo = { linea: number; etiqueta: string }

const literales = (n: ts.Node, salida: string[] = []): string[] => {
  if (ts.isStringLiteralLike(n) || ts.isNoSubstitutionTemplateLiteral(n)) salida.push(n.text)
  else if (ts.isTemplateExpression(n)) {
    salida.push(n.head.text, ...n.templateSpans.map((s) => s.literal.text))
  }
  // Con llaves: si el callback devolviera algo, `forEachChild` cortaría el recorrido en el primer hijo.
  ts.forEachChild(n, (h) => {
    literales(h, salida)
  })
  return salida
}

/** Los elementos JSX que quitan el anillo de foco sin reemplazarlo ni ser un foco solo por código. */
export function elementosSinAnillo(fuente: string): SinAnillo[] {
  const sf = ts.createSourceFile('a.tsx', fuente, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const halladas: SinAnillo[] = []
  const visitar = (n: ts.Node) => {
    if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) {
      let clases: string[] = []
      let porCodigo = false
      for (const a of n.attributes.properties) {
        if (!ts.isJsxAttribute(a)) continue
        const nombre = a.name.getText()
        if (nombre === 'className' && a.initializer) clases = literales(a.initializer)
        if (nombre === 'tabIndex' && a.initializer && /^\{\s*-1\s*\}$/.test(a.initializer.getText())) porCodigo = true
      }
      const todas = clases.flatMap((c) => c.split(/\s+/)).join(' ')
      if (SIN_ANILLO.test(todas) && !tieneReemplazo(todas) && !porCodigo) {
        halladas.push({ linea: sf.getLineAndCharacterOfPosition(n.getStart()).line + 1, etiqueta: n.getText().replace(/\s+/g, ' ').slice(0, 140) })
      }
    }
    ts.forEachChild(n, visitar)
  }
  visitar(sf)
  return halladas
}

describe('el detector de foco que no se ve', () => {
  const a = (jsx: string) => elementosSinAnillo(`export const X = () => ${jsx}`)

  it('marca un enlace o un botón con `outline-none` y sin reemplazo', () => {
    expect(a('<a href="/x" className="inline-flex outline-none hover:underline">x</a>')).toHaveLength(1)
    expect(a('<button className="focus:outline-none">x</button>')).toHaveLength(1)
    expect(a('<textarea className={cn("w-full focus:border-accion focus:outline-none")} />')).toHaveLength(1)
  })

  it('deja pasar el que pone otro anillo: `focus-visible:` o `focus:ring`', () => {
    expect(a('<a className="outline-none focus-visible:outline-2 focus-visible:outline-foco">x</a>')).toEqual([])
    expect(a('<button className={cn("outline-none", "focus-visible:ring-2 focus-visible:ring-ring")}>x</button>')).toEqual([])
    expect(a('<input className="focus:outline-none focus:ring-2 focus:ring-ring" />')).toEqual([])
  })

  it('LS137b · un anillo con opacidad (`ring-…/40`) como único indicador no cuenta', () => {
    expect(a('<input className="focus:outline-none focus:ring-2 focus:ring-primary/40" />')).toHaveLength(1)
    expect(a('<textarea className={cn("focus:outline-none", "focus:ring-2 focus:ring-[var(--algebra)]/40")} />')).toHaveLength(1)
    // Con un outline de :focus-visible al lado, sí hay indicador.
    expect(a('<input className="focus:outline-none focus:ring-primary/40 focus-visible:outline-2 focus-visible:outline-foco" />')).toEqual([])
    // Un anillo sin opacidad (con token) sigue valiendo.
    expect(a('<input className="focus:outline-none focus-visible:ring-2 focus-visible:ring-ring" />')).toEqual([])
  })

  it('deja pasar un foco solo por código (`tabIndex={-1}`)', () => {
    expect(a('<h2 tabIndex={-1} className="titulo-m outline-none">x</h2>')).toEqual([])
  })

  it('no marca lo que no quita el anillo', () => {
    expect(a('<a className="outline-2 outline-foco">x</a>')).toEqual([])
    expect(a('<a className="focus-visible:outline-none-no-es">x</a>')).toEqual([])
    expect(a('<p className="text-texto">x</p>')).toEqual([])
  })
})

function archivosTsx(carpeta: string, salida: string[] = []): string[] {
  for (const entrada of readdirSync(carpeta, { withFileTypes: true })) {
    if (entrada.name === 'node_modules' || entrada.name === '.next') continue
    const ruta = join(carpeta, entrada.name)
    if (entrada.isDirectory()) archivosTsx(ruta, salida)
    else if (entrada.name.endsWith('.tsx') && !/\.(test|spec)\./.test(entrada.name)) salida.push(ruta)
  }
  return salida
}

/** Elementos que quitan el anillo por una razón que no es un descuido: [archivo, fragmento de la etiqueta, motivo]. */
const EXCEPCIONES: ReadonlyArray<readonly [archivo: string, fragmento: string, motivo: string]> = [
  [
    'components/docente/tarjeta-de-grupo.tsx',
    'enlace-del-grupo',
    'El anillo lo lleva la tarjeta entera (`has-[.enlace-del-grupo:focus-visible]:outline-…`): el enlace es el título de una tarjeta clicable.',
  ],
]

describe('LS137 · todo `outline-none` de un elemento enfocable lleva su reemplazo', () => {
  const RAIZ = join(__dirname, '..')
  const archivos = ['app', 'components']
    .flatMap((carpeta) => archivosTsx(join(RAIZ, carpeta)))
    .map((ruta) => relative(RAIZ, ruta).replace(/\\/g, '/'))
    .filter((ruta) => !ruta.startsWith('components/ui/'))

  it('se están leyendo los archivos (no pasa en vacío)', () => {
    expect(archivos.length).toBeGreaterThan(100)
    expect(archivos).toContain('components/docente/tarjeta-de-grupo.tsx')
  })

  const hallazgos = archivos.flatMap((ruta) =>
    elementosSinAnillo(leerFuente(join(RAIZ, ruta), 'utf8')).map((h) => ({ ruta, ...h })),
  )

  it('ningún elemento nuevo pierde el anillo de foco', () => {
    const nuevos = hallazgos.filter((h) => !EXCEPCIONES.some(([archivo, fragmento]) => archivo === h.ruta && h.etiqueta.includes(fragmento)))
    expect(
      nuevos.map((h) => `${h.ruta}:${h.linea}  ${h.etiqueta}`),
      'Un elemento con `outline-none` y sin reemplazo no muestra el foco con el teclado. Sacá el `outline-none` (el anillo del sistema sale solo) o ponele `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco`.',
    ).toEqual([])
  })

  it('la lista de excepciones no tiene entradas viejas', () => {
    const sobrantes = EXCEPCIONES.filter(([archivo, fragmento]) => !hallazgos.some((h) => h.ruta === archivo && h.etiqueta.includes(fragmento)))
    expect(sobrantes.map(([archivo, fragmento]) => `${archivo}: ${fragmento}`)).toEqual([])
  })
})
