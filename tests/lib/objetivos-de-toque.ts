/**
 * LS402 · Analizador de fuente: objetivos de toque chicos (WCAG 2.5.8, mínimo 24×24 px; el sistema usa 44).
 *
 *  - `boton-solo-icono-chico`: `<button>`/`<Button>`/`<Boton>` con `size-N` (o `h-N` y `w-N`) de 24 px o menos (N ≤ 6) y sin área
 *    extendida (`after:-inset-*` / `before:-inset-*`) ni `min-h-`/`min-w-` de 44 px. Un ícono de 16 px con 4 px de aire no alcanza.
 *  - `boton-bajo`: `<button>`/`<Button>`/`<Boton>` con `min-h-5` a `min-h-10` (20–40 px) y sin área extendida: el alto de toque del sistema es `min-h-11`.
 *  - `casilla-chica`: `<input type="checkbox|radio">` o `<Checkbox>` sin tamaño propio de al menos `size-5` (20 px, que con la
 *    separación entre filas cumple la excepción de espaciado) y que no esté dentro de una `<label>` de `min-h-10` o más (la etiqueta
 *    es el objetivo). El tamaño del navegador por defecto (13 px) y `size-4` no pasan.
 */
import ts from 'typescript'

export type Motivo = 'boton-solo-icono-chico' | 'casilla-chica' | 'boton-bajo'
export type Hallazgo = { linea: number; tag: string; motivo: Motivo }

const BOTONES = new Set(['button', 'Button', 'Boton'])
const num = (re: RegExp, s: string): number | null => {
  const m = re.exec(s)
  return m ? Number(m[1]) : null
}
const SIZE = /(?<![\w:[-])size-(\d+(?:\.\d+)?)(?![\w./-])/
const H = /(?<![\w:[-])h-(\d+(?:\.\d+)?)(?![\w./-])/
const W = /(?<![\w:[-])w-(\d+(?:\.\d+)?)(?![\w./-])/
const EXTENDIDA = /(?:after|before):-inset-|(?<![\w:[-])min-(?:h|w)-(?:1[0-9]|[2-9]\d)\b/

type El = ts.JsxOpeningElement | ts.JsxSelfClosingElement

export function analizarToque(codigo: string): Hallazgo[] {
  const sf = ts.createSourceFile('x.tsx', codigo, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const salida: Hallazgo[] = []
  const atributos = (el: El) => {
    const m = new Map<string, string>()
    for (const a of el.attributes.properties) if (ts.isJsxAttribute(a)) m.set(a.name.getText(sf), a.initializer ? a.initializer.getText(sf) : 'true')
    return m
  }
  const dentroDeEtiquetaGrande = (n: ts.Node): boolean => {
    for (let a: ts.Node | undefined = n.parent; a; a = a.parent) {
      if (ts.isJsxElement(a) && a.openingElement.tagName.getText(sf) === 'label') return /min-h-(?:1[0-9]|[2-9]\d)\b/.test(a.openingElement.attributes.getText(sf))
    }
    return false
  }
  const visitar = (n: ts.Node) => {
    if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) {
      const tag = n.tagName.getText(sf)
      const at = atributos(n)
      const cls = at.get('className') ?? ''
      const linea = sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1
      if (BOTONES.has(tag)) {
        const s = num(SIZE, cls)
        const h = num(H, cls)
        const w = num(W, cls)
        const chico = (s !== null && s <= 6) || (h !== null && w !== null && h <= 6 && w <= 6)
        if (chico && !EXTENDIDA.test(cls)) salida.push({ linea, tag, motivo: 'boton-solo-icono-chico' })
      }
      const mh = num(/(?<![\w:[-])min-h-(\d+)(?![\w./-])/, cls)
      if (BOTONES.has(tag) && mh !== null && mh >= 5 && mh <= 10 && !EXTENDIDA.test(cls)) salida.push({ linea, tag, motivo: 'boton-bajo' })
      const esCasilla = tag === 'Checkbox' || (tag === 'input' && /["'](?:checkbox|radio)["']/.test(at.get('type') ?? ''))
      if (esCasilla) {
        const s = num(SIZE, cls)
        if ((s === null || s < 5) && !/(?<![\w:[-])size-full\b/.test(cls) && !dentroDeEtiquetaGrande(n)) salida.push({ linea, tag, motivo: 'casilla-chica' })
      }
    }
    ts.forEachChild(n, visitar)
  }
  visitar(sf)
  return salida
}
