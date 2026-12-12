/**
 * LS485 · Orden de Tab (WCAG 2.4.3), con el compilador de TypeScript, en `app/` y `components/`:
 *  - ningún `tabIndex` positivo (`tabIndex={1}`, `tabIndex: 2`, `setAttribute('tabindex', '3')`): pisa el orden natural del documento;
 *  - un `tabIndex` que puede valer 0 (literal, o un condicional como `activa ? 0 : -1` del roving tabindex) solo va en algo que se opera:
 *    una etiqueta interactiva (`a`, `button`, `input`, `Link`, `Boton`…) o con `role`, `onKeyDown`/`onKeyUp`/`onClick`. Una región con scroll
 *    es la excepción con motivo (hay que poder desplazarla con teclado): lleva `role="region"` y nombre.
 * `tabIndex={-1}` no entra la cuenta: solo recibe foco por código.
 */
import { readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'

const RAIZ = join(__dirname, '..')
const INTERACTIVAS = new Set(['a', 'button', 'input', 'select', 'textarea', 'summary', 'Link', 'Button', 'Boton', 'Input', 'Textarea', 'Campo', 'label'])
const OPERABLES = new Set(['role', 'onKeyDown', 'onKeyUp', 'onClick', 'onKeyPress'])

function archivos(dir: string, salida: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n.startsWith('.')) continue
    const ruta = join(dir, n)
    if (statSync(ruta).isDirectory()) archivos(ruta, salida)
    else if (/\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n)) salida.push(ruta)
  }
  return salida
}

type Hallazgo = { motivo: 'positivo' | 'sin-operar'; linea: number }

/** Los números que puede tomar la expresión de un tabIndex (literales, ramas de un condicional). */
function valores(e: ts.Expression): number[] {
  if (ts.isParenthesizedExpression(e)) return valores(e.expression)
  if (ts.isNumericLiteral(e)) return [Number(e.text)]
  if (ts.isPrefixUnaryExpression(e) && e.operator === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(e.operand)) return [-Number(e.operand.text)]
  if (ts.isConditionalExpression(e)) return [...valores(e.whenTrue), ...valores(e.whenFalse)]
  if (ts.isBinaryExpression(e) && (e.operatorToken.kind === ts.SyntaxKind.BarBarToken || e.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken)) return [...valores(e.left), ...valores(e.right)]
  return []
}

export function analizar(texto: string, nombre = 'x.tsx'): Hallazgo[] {
  const f = ts.createSourceFile(nombre, texto, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const salida: Hallazgo[] = []
  const linea = (n: ts.Node) => f.getLineAndCharacterOfPosition(n.getStart(f)).line + 1
  const nombreDe = (p: ts.ObjectLiteralElementLike | ts.JsxAttributeLike) => (p.name && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)) ? p.name.text : '')
  const visitar = (n: ts.Node) => {
    // <x tabIndex={…}>
    if (ts.isJsxAttribute(n) && n.name.getText(f) === 'tabIndex' && n.initializer) {
      const expr = ts.isJsxExpression(n.initializer) ? n.initializer.expression : n.initializer
      const vs = expr ? (ts.isStringLiteral(expr) ? [Number(expr.text)] : valores(expr)) : []
      if (vs.some((v) => v > 0)) salida.push({ motivo: 'positivo', linea: linea(n) })
      else if (vs.includes(0)) {
        const apertura = n.parent.parent
        const attrs = ts.isJsxOpeningElement(apertura) || ts.isJsxSelfClosingElement(apertura) ? apertura.attributes.properties : []
        const etiqueta = ts.isJsxOpeningElement(apertura) || ts.isJsxSelfClosingElement(apertura) ? apertura.tagName.getText(f) : ''
        const nombres = attrs.map((a) => (ts.isJsxAttribute(a) ? a.name.getText(f) : ''))
        const spread = attrs.some((a) => ts.isJsxSpreadAttribute(a))
        if (!INTERACTIVAS.has(etiqueta) && !nombres.some((x) => OPERABLES.has(x)) && !spread) salida.push({ motivo: 'sin-operar', linea: linea(n) })
      }
    }
    // { tabIndex: … } en un objeto
    if (ts.isPropertyAssignment(n) && nombreDe(n) === 'tabIndex' && ts.isObjectLiteralExpression(n.parent)) {
      const vs = valores(n.initializer)
      if (vs.some((v) => v > 0)) salida.push({ motivo: 'positivo', linea: linea(n) })
      else if (vs.includes(0) && !n.parent.properties.some((p) => OPERABLES.has(nombreDe(p)))) salida.push({ motivo: 'sin-operar', linea: linea(n) })
    }
    // el.tabIndex = 2 · el.setAttribute('tabindex', '2')
    if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isPropertyAccessExpression(n.left) && n.left.name.text === 'tabIndex' && valores(n.right).some((v) => v > 0)) salida.push({ motivo: 'positivo', linea: linea(n) })
    if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && n.expression.name.text === 'setAttribute' && n.arguments.length === 2 && ts.isStringLiteral(n.arguments[0]) && n.arguments[0].text.toLowerCase() === 'tabindex') {
      const v = n.arguments[1]
      if ((ts.isStringLiteral(v) || ts.isNumericLiteral(v)) && Number(v.text) > 0) salida.push({ motivo: 'positivo', linea: linea(n) })
    }
    ts.forEachChild(n, visitar)
  }
  visitar(f)
  return salida
}

describe('el analizador de tabIndex', () => {
  it('encuentra los positivos', () => {
    expect(analizar('const a = <div tabIndex={1} role="x" />').map((h) => h.motivo)).toEqual(['positivo'])
    expect(analizar("const a = <div tabIndex=\"2\" />").map((h) => h.motivo)).toEqual(['positivo'])
    expect(analizar('const o = { tabIndex: 3 }').map((h) => h.motivo)).toEqual(['positivo'])
    expect(analizar("el.setAttribute('tabindex', '4')").map((h) => h.motivo)).toEqual(['positivo'])
    expect(analizar('el.tabIndex = 5').map((h) => h.motivo)).toEqual(['positivo'])
    expect(analizar('const a = <div role="r" tabIndex={x ? 1 : -1} />').map((h) => h.motivo)).toEqual(['positivo'])
  })
  it('marca tabIndex 0 en algo que no se opera y deja pasar lo que sí', () => {
    expect(analizar('const a = <div tabIndex={0}>x</div>').map((h) => h.motivo)).toEqual(['sin-operar'])
    expect(analizar('const a = <div tabIndex={on ? 0 : -1}>x</div>').map((h) => h.motivo)).toEqual(['sin-operar'])
    expect(analizar('const a = <div role="region" tabIndex={0}>x</div>')).toEqual([])
    expect(analizar('const a = <div onKeyDown={f} tabIndex={0}>x</div>')).toEqual([])
    expect(analizar('const a = <button tabIndex={0}>x</button>')).toEqual([])
    expect(analizar('const a = <div tabIndex={-1}>x</div>')).toEqual([])
    expect(analizar("const o = { role: 'region', tabIndex: 0 }")).toEqual([])
  })
})

describe('LS485 · orden de Tab', () => {
  const todos: Record<string, Hallazgo[]> = {}
  for (const carpeta of ['app', 'components']) {
    for (const ruta of archivos(join(RAIZ, carpeta))) {
      const rel = relative(RAIZ, ruta).split(sep).join('/')
      const h = analizar(leerFuente(ruta), rel)
      if (h.length > 0) todos[rel] = h
    }
  }
  const lista = (m: Hallazgo['motivo']) => Object.entries(todos).flatMap(([r, hs]) => hs.filter((h) => h.motivo === m).map((h) => `${r}:${h.linea}`))

  it('ningún tabIndex positivo', () => expect(lista('positivo')).toEqual([]))
  it('un tabIndex 0 va en algo que se opera (etiqueta interactiva, role o teclado)', () => expect(lista('sin-operar')).toEqual([]))
})
