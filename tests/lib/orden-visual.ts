/**
 * LS453 · Analizador de clases que cambian el orden VISUAL sin cambiar el del DOM (el de Tab y el del lector de pantalla):
 * WCAG 1.3.2 (secuencia significativa) y 2.4.3 (orden del foco). Mira los textos de las clases (literales y plantillas) y devuelve
 * cada una de estas: `flex-row-reverse`, `flex-col-reverse`, `order-N`/`order-first`/`order-last`/`order-none` (con o sin prefijo de
 * breakpoint), `col-start-N` y `row-start-N`.
 */
import ts from 'typescript'

export interface ReordenVisual {
  clase: string
  linea: number
}

const REORDEN = /(?<![\w[-])(?:[a-z0-9]+:)*(flex-row-reverse|flex-col-reverse|order-(?:first|last|none|\d+)|col-start-\d+|row-start-\d+)(?![\w-])/g

export function reordenesVisuales(texto: string, archivo = 'x.tsx'): ReordenVisual[] {
  const sf = ts.createSourceFile(archivo, texto, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const salida: ReordenVisual[] = []
  const visitar = (n: ts.Node) => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) {
      const t = ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) ? n.text : n.text
      for (const m of t.matchAll(REORDEN)) salida.push({ clase: m[1]!, linea: sf.getLineAndCharacterOfPosition(n.getStart()).line + 1 })
    }
    ts.forEachChild(n, visitar)
  }
  visitar(sf)
  return salida
}
