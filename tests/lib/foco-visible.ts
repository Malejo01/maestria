/**
 * LS419 · Analizador de fuente: foco visible en los controles propios (WCAG 2.4.7 y 1.4.11).
 *
 * `app/globals.css` dibuja `:focus-visible { outline: 2px solid var(--foco) }` en `@layer base`; una utilidad `outline-none` (capa de
 * utilidades) le gana. Por eso:
 *  - `foco-sin-indicador`: un control interactivo (`button`, `a`, `Link`, `input`, `select`, `textarea`, `summary`, `Button`, `Boton`,
 *    `Input`, `Textarea`, `role="button"`, `tabIndex={0}`…) con `outline-none`/`outline-hidden`/`outline-0` y sin un
 *    `focus-visible:ring-*` / `focus-visible:outline-*` (de ancho o de color) que lo reemplace.
 *  - `foco-sin-contraste`: el color del anillo o del contorno de foco (`focus-visible:ring-<token>`, `…outline-<token>`) tiene menos
 *    de 3:1 contra la tarjeta o la página, en alguno de los dos temas.
 * El foco también puede dibujarse en un ancestro: si el elemento lleva una clase `X` y el mismo archivo tiene `has-[.X:focus-visible]:…`, pasa.
 *  - `foco-oculto`: un `<input>` invisible (`opacity-0`, `sr-only`) cuyo archivo no dibuja el foco en otro elemento (`peer-focus-visible:`, `focus-within:ring|outline-*` en la etiqueta, o
 *    `has-[:focus-visible]`): el contorno global se pintaría con opacidad 0.
 * Un `tabIndex={-1}` (foco programático: títulos, `<main>`) no es un control y queda fuera. Las clases se resuelven también cuando
 * vienen de una constante de texto del mismo archivo (`const CAMPO = '…'` usada como `className={CAMPO}` o en `${CAMPO}`).
 */
import ts from 'typescript'
import { TEMAS, TOKENS, contraste } from './contraste'

export type Motivo = 'foco-sin-indicador' | 'foco-sin-contraste' | 'foco-oculto'
export type Hallazgo = { linea: number; tag: string; motivo: Motivo; detalle?: string }

const CONTROLES = new Set(['button', 'a', 'Link', 'input', 'select', 'textarea', 'summary', 'Button', 'Boton', 'Input', 'Textarea'])
const SIN_CONTORNO = /(?<![\w-])(?:focus(?:-visible)?:)?outline-(?:none|hidden|0)(?![\w-])/
const REEMPLAZO = /(?<![\w-])focus-visible:(?:ring|outline)-(?!none|hidden|0\b|offset)[\w/[\]-]+|(?<![\w-])focus-visible:ring(?![\w-])|(?<![\w-])focus-within:ring-/
const COLOR_DE_FOCO = /(?<![\w-])focus(?:-visible)?:(?:ring|outline)-([a-z][a-z-]*)(?![\w/[\]-])/g
const ALIAS: Record<string, string> = { ring: 'foco' }
const NO_ES_COLOR = /^(?:offset|none|hidden|inset|dashed|dotted|double|solid)/

type El = ts.JsxOpeningElement | ts.JsxSelfClosingElement

function constantesDeTexto(sf: ts.SourceFile): Map<string, string> {
  const m = new Map<string, string>()
  const v = (n: ts.Node) => {
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer && (ts.isStringLiteral(n.initializer) || ts.isNoSubstitutionTemplateLiteral(n.initializer))) m.set(n.name.text, n.initializer.text)
    ts.forEachChild(n, v)
  }
  v(sf)
  return m
}

function clasesDe(expr: ts.Node, consts: Map<string, string>): string {
  const partes: string[] = []
  const v = (n: ts.Node) => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) partes.push(n.text)
    else if (ts.isIdentifier(n) && consts.has(n.text)) partes.push(consts.get(n.text) as string)
    ts.forEachChild(n, v)
  }
  v(expr)
  return partes.join(' ')
}

export function analizarFoco(codigo: string): Hallazgo[] {
  const sf = ts.createSourceFile('x.tsx', codigo, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const consts = constantesDeTexto(sf)
  const salida: Hallazgo[] = []
  const visitar = (n: ts.Node) => {
    if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) {
      const el: El = n
      const tag = el.tagName.getText(sf)
      let clases = ''
      let role = ''
      let tabIndex = ''
      for (const a of el.attributes.properties) {
        if (!ts.isJsxAttribute(a) || !a.initializer) continue
        const nombre = a.name.getText(sf)
        if (nombre === 'className') clases = clasesDe(a.initializer, consts)
        if (nombre === 'role') role = a.initializer.getText(sf)
        if (nombre === 'tabIndex') tabIndex = a.initializer.getText(sf)
      }
      const interactivo = (CONTROLES.has(tag) || /button|link|checkbox|switch|tab|menuitem/.test(role) || /\{\s*0\s*\}/.test(tabIndex)) && !/-1/.test(tabIndex)
      const linea = sf.getLineAndCharacterOfPosition(el.getStart(sf)).line + 1
      const lo_dibuja_un_ancestro = clases.split(/\s+/).some((c) => c && codigo.includes(`has-[.${c}:focus-visible]`))
      if (interactivo && SIN_CONTORNO.test(clases) && !REEMPLAZO.test(clases) && !lo_dibuja_un_ancestro) salida.push({ linea, tag, motivo: 'foco-sin-indicador' })
      if (tag === 'input' && /(?<![\w:-])(?:opacity-0|sr-only)(?![\w-])/.test(clases) && !/peer-focus-visible:|focus-within:(?:ring|outline)-|has-\[:focus-visible\]|has-\[input:focus-visible\]|group-focus-visible:/.test(codigo)) salida.push({ linea, tag, motivo: 'foco-oculto' })
      for (const m of clases.matchAll(COLOR_DE_FOCO)) {
        if (NO_ES_COLOR.test(m[1])) continue
        const token = ALIAS[m[1]] ?? m[1]
        if (!(token in TOKENS.claro)) continue
        for (const tema of TEMAS) {
          for (const fondo of ['superficie-tarjeta', 'superficie-base']) {
            const r = contraste(TOKENS[tema][token], TOKENS[tema][fondo])
            if (r < 3) salida.push({ linea, tag, motivo: 'foco-sin-contraste', detalle: `${m[0]} sobre ${fondo} (${tema}) = ${r.toFixed(2)}` })
          }
        }
      }
    }
    ts.forEachChild(n, visitar)
  }
  visitar(sf)
  return salida
}
