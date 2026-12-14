/**
 * LS384 · Analizador de fuente: lo que se rompe con el texto al 200 % o a 320 px (WCAG 1.4.4 y 1.4.10).
 *
 *  - `truncate-sin-title`: un elemento con `truncate` (o `sm:truncate`…) corta el texto con «…». Sin `title`, el resto no se puede
 *    leer. Si el texto es de la interfaz, lo correcto es dejarlo partir renglón; si viene de datos (nombre, materia, correo), `title`.
 *  - `boton-de-altura-fija`: `<Button>`/`<Boton>` con `h-11`/`h-12`/`h-14`/`h-16` a secas: con el texto agrandado, un rótulo que parte
 *    en dos renglones se desborda. Va `min-h-N h-auto` (el alto de toque se conserva y crece con el texto).
 */
import ts from 'typescript'

export type Motivo = 'truncate-sin-title' | 'boton-de-altura-fija'
export type Hallazgo = { linea: number; tag: string; motivo: Motivo }

const TRUNCATE = /(?<![\w-])(?:[\w[\]-]+:)*truncate(?![\w-])/
const ALTURA_FIJA = /(?<![\w:[-])h-(?:11|12|14|16)(?![\w-])/
const BOTONES = new Set(['Button', 'Boton'])

type El = ts.JsxOpeningElement | ts.JsxSelfClosingElement

export function analizarZoom(codigo: string): Hallazgo[] {
  const fuente = ts.createSourceFile('x.tsx', codigo, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const salida: Hallazgo[] = []
  const visitar = (n: ts.Node) => {
    if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) {
      const el: El = n
      const tag = el.tagName.getText(fuente)
      let clases = ''
      let title = false
      for (const a of el.attributes.properties) {
        if (!ts.isJsxAttribute(a)) continue
        const nombre = a.name.getText(fuente)
        if (nombre === 'title') title = true
        if (nombre === 'className' && a.initializer) clases = a.initializer.getText(fuente)
      }
      const linea = fuente.getLineAndCharacterOfPosition(el.getStart(fuente)).line + 1
      if (TRUNCATE.test(clases) && !title) salida.push({ linea, tag, motivo: 'truncate-sin-title' })
      if (BOTONES.has(tag) && ALTURA_FIJA.test(clases)) salida.push({ linea, tag, motivo: 'boton-de-altura-fija' })
    }
    ts.forEachChild(n, visitar)
  }
  visitar(fuente)
  return salida
}
