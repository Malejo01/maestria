/**
 * LS447 · Analizador de lo que se toca con el mouse y no con el teclado. Motivos:
 *  - `click-en-no-interactivo`: `onClick` en un elemento nativo que no es un control (`div`, `span`, `li`, `tr`, `img`, `svg`…) sin
 *    `role` + `tabIndex` + `onKeyDown`. Lo preferido es un `<button type="button">`. Un `onClick` que solo hace `stopPropagation()`
 *    (un contenedor que corta la burbuja, no una acción) y un `role="presentation"`/`"none"` no cuentan.
 *  - `tabindex-positivo`: `tabIndex={n}` con n > 0 (rompe el orden natural del foco).
 *  - `enlace-sin-href`: `<a>` sin `href` (no entra en el orden de tabulación ni se activa con Enter). Con `{...props}` el `href` puede
 *    venir de afuera (EnlaceExterno): no se marca.
 *  - `control-dentro-de-control`: un botón o enlace dentro de otro botón o enlace (HTML inválido; el lector de pantalla y el teclado no
 *    saben a cuál van). `<Boton asChild>`/`<Button asChild>` no es un control propio: pasa su clase al hijo.
 */
import ts from 'typescript'

export type MotivoClic = 'click-en-no-interactivo' | 'tabindex-positivo' | 'enlace-sin-href' | 'control-dentro-de-control'
export interface HallazgoClic {
  motivo: MotivoClic
  linea: number
  etiqueta: string
}

const NO_INTERACTIVOS = new Set([
  'div', 'span', 'li', 'ul', 'ol', 'tr', 'td', 'th', 'tbody', 'thead', 'table', 'img', 'svg', 'p', 'section', 'article', 'header', 'footer', 'main', 'aside', 'nav',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'figure', 'figcaption', 'dl', 'dt', 'dd', 'strong', 'em', 'b', 'i', 'small', 'path', 'g', 'circle', 'rect',
])
const CONTROLES = new Set(['button', 'a', 'Link', 'Boton', 'Button'])
/** Componentes que, con `asChild`, no son un control propio. */
const COMO_HIJO = new Set(['Boton', 'Button'])

/** Contenedores de la app que son un `div` con otro nombre (Card, motion.div…). */
const esContenedor = (etiqueta: string) => NO_INTERACTIVOS.has(etiqueta) || /^Card(Content|Header|Footer)?$/.test(etiqueta) || /^motion\.(div|li|span|section|article|p|img|svg|tr|td|ul|ol)$/.test(etiqueta)

function atributo(el: ts.JsxOpeningLikeElement, nombre: string): ts.JsxAttribute | undefined {
  for (const a of el.attributes.properties) if (ts.isJsxAttribute(a) && a.name.getText() === nombre) return a
  return undefined
}

function soloCortaLaBurbuja(a: ts.JsxAttribute): boolean {
  const e = a.initializer && ts.isJsxExpression(a.initializer) ? a.initializer.expression : undefined
  if (!e) return false
  const t = e.getText()
  // `(e) => e.stopPropagation()` o `(e) => { e.stopPropagation() }`, sin hacer nada más.
  return /^\(?\s*\w*\s*\)?\s*=>\s*\{?\s*\w+\.stopPropagation\(\)\s*;?\s*\}?$/.test(t)
}

function esControlPropio(el: ts.JsxOpeningLikeElement): boolean {
  const etiqueta = el.tagName.getText()
  if (!CONTROLES.has(etiqueta)) return false
  if (COMO_HIJO.has(etiqueta) && atributo(el, 'asChild')) return false
  // Un `<a>`/`<Link>` sin `href` o un botón `disabled` igual es un control: se cuenta.
  return true
}

export function analizarClics(texto: string, archivo = 'x.tsx'): HallazgoClic[] {
  const sf = ts.createSourceFile(archivo, texto, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const salida: HallazgoClic[] = []
  const linea = (n: ts.Node) => sf.getLineAndCharacterOfPosition(n.getStart()).line + 1

  const visitar = (n: ts.Node, dentroDeControl: boolean) => {
    let sigueDentro = dentroDeControl
    const abre = ts.isJsxElement(n) ? n.openingElement : ts.isJsxSelfClosingElement(n) ? n : null
    if (abre) {
      const etiqueta = abre.tagName.getText()
      const clic = atributo(abre, 'onClick')
      if (clic && esContenedor(etiqueta) && !soloCortaLaBurbuja(clic)) {
        const rol = atributo(abre, 'role')?.initializer?.getText() ?? ''
        const presentacion = /presentation|none/.test(rol)
        const teclado = !!atributo(abre, 'role') && !!atributo(abre, 'tabIndex') && !!atributo(abre, 'onKeyDown')
        if (!presentacion && !teclado) salida.push({ motivo: 'click-en-no-interactivo', linea: linea(abre), etiqueta })
      }
      const tab = atributo(abre, 'tabIndex')?.initializer?.getText()
      const num = tab ? /-?\d+/.exec(tab)?.[0] : undefined
      if (num !== undefined && Number(num) > 0 && !tab!.includes('-')) salida.push({ motivo: 'tabindex-positivo', linea: linea(abre), etiqueta })
      if (etiqueta === 'a' && !atributo(abre, 'href') && !abre.attributes.properties.some(ts.isJsxSpreadAttribute)) salida.push({ motivo: 'enlace-sin-href', linea: linea(abre), etiqueta })
      if (esControlPropio(abre)) {
        if (dentroDeControl) salida.push({ motivo: 'control-dentro-de-control', linea: linea(abre), etiqueta })
        sigueDentro = true
      }
    }
    ts.forEachChild(n, (h) => visitar(h, sigueDentro))
  }
  visitar(sf, false)
  return salida
}
