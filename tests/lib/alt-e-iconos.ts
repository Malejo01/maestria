/**
 * LS348 · Analizador de fuente: imágenes e íconos sin texto alternativo adecuado.
 *
 *  - `<img>` / `<Image>`: tiene que llevar `alt`. Un `alt` literal no empieza con «imagen de», «foto de», «ícono de»… (el lector ya dice
 *    «imagen») y no repite el texto que la acompaña en el mismo bloque.
 *  - `<svg>`: o es decorativo (`aria-hidden`, propio o de un ancestro del mismo componente) o se nombra (`role="img"` con `aria-label`,
 *    `aria-labelledby` o un `<title>` adentro).
 *  - Íconos de `lucide-react`: la librería les pone `aria-hidden` sola si no tienen nombre. Lo que se busca acá es el ícono que parece
 *    informar algo y está solo: sin texto en su contenedor, sin nombre propio ni del contenedor, sin un ancestro que lo oculte.
 *  - LS415: un `<button>`/`<a>`/`<Link>`/`<Button>`/`<Boton>` cuyo único contenido son íconos (lucide o `<svg>`) lleva `aria-label` o
 *    `aria-labelledby`; `title` solo no alcanza (los lectores no lo anuncian siempre y en el celular no existe). Con un `<span className="sr-only">`
 *    el control ya no es «solo ícono». Un ícono de lucide con `aria-label`/`title` junto a texto visible repite el nombre: va `aria-hidden`
 *    (lucide 0.564 lo pone solo si el ícono no tiene ninguna prop de accesibilidad).
 */
import ts from 'typescript'

export type Motivo =
  | 'img-sin-alt'
  | 'alt-con-prefijo'
  | 'alt-repite-texto'
  | 'svg-sin-nombre'
  | 'svg-con-spread'
  | 'icono-suelto'
  | 'control-solo-icono-sin-nombre'
  | 'icono-con-nombre-junto-a-texto'

export type Hallazgo = { ruta: string; linea: number; tag: string; motivo: Motivo; texto: string }

const PREFIJO_REDUNDANTE = /^\s*(imagen|imágen|foto|fotografía|ícono|icono|gráfico de|captura de pantalla|picture|image|photo|icon)\b\s*(de|del|of)?\b/i
export const esAltRedundante = (alt: string): boolean => PREFIJO_REDUNDANTE.test(alt) && /^\s*(imagen|imágen|foto|fotografía|ícono|icono|picture|image|photo|icon)\s+(de|del|of)\b/i.test(alt)

type El = ts.JsxOpeningElement | ts.JsxSelfClosingElement

function attrs(el: El): { map: Map<string, string | true>; spread: boolean } {
  const map = new Map<string, string | true>()
  let spread = false
  for (const a of el.attributes.properties) {
    if (ts.isJsxSpreadAttribute(a)) {
      spread = true
      continue
    }
    let valor: string | true = true
    if (a.initializer) {
      if (ts.isStringLiteral(a.initializer)) valor = a.initializer.text
      else if (ts.isJsxExpression(a.initializer) && a.initializer.expression) {
        const e = a.initializer.expression
        valor = ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e) ? e.text : `{${e.getText()}}`
      }
    }
    map.set(a.name.getText(), valor)
  }
  return { map, spread }
}

/** El elemento JSX que lo contiene, saltando expresiones (`cond ? <A /> : <B />`, `&&`, `.map`). */
const contenedorDe = (n: ts.Node): ts.Node | undefined => {
  for (let p: ts.Node | undefined = n.parent; p; p = p.parent) if (ts.isJsxElement(p) || ts.isJsxFragment(p)) return p
  return undefined
}

const aperturaDe = (n: ts.Node): El | null => (ts.isJsxElement(n) ? n.openingElement : ts.isJsxSelfClosingElement(n) ? n : null)

/** Texto que acompaña: JsxText y expresiones de los hijos directos de un nodo (sin entrar en elementos hijos que tengan `alt`). */
function textosDeHijos(nodo: ts.Node): string[] {
  const salida: string[] = []
  const visitar = (n: ts.Node): void => {
    if (ts.isJsxText(n)) {
      const t = n.getText().replace(/\s+/g, ' ').trim()
      if (t) salida.push(t)
    } else if (ts.isJsxExpression(n) && n.expression) salida.push(n.expression.getText().trim())
    else if (ts.isJsxElement(n) || ts.isJsxFragment(n)) n.children.forEach(visitar)
  }
  if (ts.isJsxElement(nodo) || ts.isJsxFragment(nodo)) nodo.children.forEach(visitar)
  return salida
}


const CONTROLES = new Set(['button', 'a', 'Link', 'Button', 'Boton'])

export function analizar(fuente: string, ruta: string): Hallazgo[] {
  const sf = ts.createSourceFile(ruta, fuente, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)

  const lucide = new Set<string>()
  for (const s of sf.statements) {
    if (ts.isImportDeclaration(s) && ts.isStringLiteral(s.moduleSpecifier) && s.moduleSpecifier.text === 'lucide-react' && s.importClause?.namedBindings && ts.isNamedImports(s.importClause.namedBindings)) {
      for (const e of s.importClause.namedBindings.elements) if (!e.isTypeOnly) lucide.add(e.name.text)
    }
  }

  const hallazgos: Hallazgo[] = []
  const poner = (el: El, motivo: Motivo) =>
    hallazgos.push({ ruta, linea: sf.getLineAndCharacterOfPosition(el.getStart()).line + 1, tag: el.tagName.getText(), motivo, texto: el.getText().replace(/\s+/g, ' ').slice(0, 110) })

  /** ¿Algún ancestro (hasta el límite de la función que lo contiene) lo oculta, lo nombra o lo rotula? */
  const ancestroOculta = (n: ts.Node): boolean => {
    for (let p: ts.Node | undefined = n.parent; p; p = p.parent) {
      if (ts.isFunctionLike(p)) return false
      const a = aperturaDe(p)
      if (a) {
        const { map } = attrs(a)
        if (map.has('aria-hidden') && map.get('aria-hidden') !== 'false') return true
      }
    }
    return false
  }

  const recorrer = (n: ts.Node): void => {
    const a = aperturaDe(n)
    if (a) {
      const tag = a.tagName.getText()
      const { map, spread } = attrs(a)
      if (CONTROLES.has(tag) && ts.isJsxElement(n) && !spread) {
        const hijos = n.children.filter((h) => !(ts.isJsxText(h) && !h.getText().trim()))
        const esIcono = (h: ts.JsxChild) => {
          const ap = ts.isJsxElement(h) ? h.openingElement : ts.isJsxSelfClosingElement(h) ? h : null
          if (!ap) return false
          const t = ap.tagName.getText()
          return t === 'svg' || lucide.has(t)
        }
        if (hijos.length > 0 && hijos.every(esIcono) && !map.has('aria-label') && !map.has('aria-labelledby')) poner(a, 'control-solo-icono-sin-nombre')
        if (hijos.some((h) => ts.isJsxText(h))) {
          for (const h of hijos) {
            const ap = ts.isJsxSelfClosingElement(h) ? h : ts.isJsxElement(h) ? h.openingElement : null
            if (ap && lucide.has(ap.tagName.getText())) {
              const at = attrs(ap).map
              if ((at.has('aria-label') || at.has('title')) && !at.has('aria-hidden')) poner(ap, 'icono-con-nombre-junto-a-texto')
            }
          }
        }
      }
      if (tag === 'img' || tag === 'Image') {
        const alt = map.get('alt')
        if (alt === undefined) poner(a, 'img-sin-alt')
        else if (typeof alt === 'string' && !alt.startsWith('{')) {
          if (esAltRedundante(alt)) poner(a, 'alt-con-prefijo')
          else if (alt.trim()) {
            const cont = contenedorDe(n)
            const hermanos = cont ? textosDeHijos(cont) : []
            if (hermanos.some((t) => t === alt.trim())) poner(a, 'alt-repite-texto')
          }
        } else if (typeof alt === 'string') {
          const expr = alt.slice(1, -1)
          const cont = contenedorDe(n)
          const hermanos = cont ? textosDeHijos(cont) : []
          if (hermanos.some((t) => t === expr || t === `{${expr}}`)) poner(a, 'alt-repite-texto')
        }
      } else if (tag === 'svg') {
        const nombrado = map.has('aria-label') || map.has('aria-labelledby') || (ts.isJsxElement(n) && n.children.some((h) => ts.isJsxElement(h) && h.openingElement.tagName.getText() === 'title'))
        const oculto = map.has('aria-hidden') && map.get('aria-hidden') !== 'false'
        if (!oculto && !(map.get('role') === 'img' && nombrado) && !(nombrado && map.get('role') !== 'presentation') && !ancestroOculta(n)) {
          poner(a, spread ? 'svg-con-spread' : 'svg-sin-nombre')
        }
      } else if (lucide.has(tag)) {
        const nombrado = map.has('aria-label') || map.has('aria-labelledby') || map.has('title') || map.has('aria-hidden')
        if (!nombrado && !spread && !ancestroOculta(n)) {
          // ¿Su contenedor lo acompaña con texto o lo nombra?
          const padre = contenedorDe(n)
          const ap = padre ? aperturaDe(padre) : null
          let contenedorNombrado = false
          if (ap) {
            const pa = attrs(ap).map
            contenedorNombrado = pa.has('aria-label') || pa.has('aria-labelledby') || pa.has('title') || pa.has('aria-hidden')
          }
          const otros = padre ? textosDeHijos(padre).length : 0
          // Un ícono dentro de un elemento con otro texto (aunque sea un hermano en un nivel superior) se lee con él: sube hasta 3 niveles.
          let conTexto = otros > 0
          for (let p = padre ? contenedorDe(padre) : undefined, i = 0; !conTexto && p && i < 2; p = contenedorDe(p), i++) conTexto = textosDeHijos(p).length > 0
          if (!contenedorNombrado && !conTexto) poner(a, 'icono-suelto')
        }
      }
    }
    ts.forEachChild(n, recorrer)
  }
  recorrer(sf)
  return hallazgos
}
