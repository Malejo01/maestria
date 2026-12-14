/**
 * LS337 · Analizador de fuente: controles sin nombre accesible.
 *
 * Recorre un archivo .tsx con el compilador de TypeScript y devuelve los controles cuyo nombre no se puede deducir de la fuente:
 *  - `<input>`, `<select>`, `<textarea>` (y los componentes que los envuelven: Input, Textarea, Checkbox, Interruptor, CampoDeUnaLinea)
 *    sin `aria-label`, `aria-labelledby`, `title`, sin un `<label htmlFor>` que apunte a su `id` y sin un `<label>` (o un componente local
 *    que renderiza un `<label>` alrededor de `children`) que los envuelva. Un `placeholder` NO es un nombre: desaparece al escribir.
 *  - `<button>` / `Boton` / `Button` sin texto: sin `aria-label`, `aria-labelledby` ni `title`, y sin hijos que sean texto, una expresión
 *    (`{titulo}`, `{T.x}`) o un elemento con nombre. Un ícono solo, o una variable con pinta de ícono (`{icono}`), no es un nombre.
 *
 * Lo que no puede decidir (un `{...props}` que trae el nombre, un componente hijo que dibuja el texto) se reporta igual con su motivo:
 * la guardia lo acepta sólo si está en su lista de excepciones, con la razón escrita.
 */
import ts from 'typescript'

export type Hallazgo = { ruta: string; linea: number; tag: string; motivo: Motivo; texto: string }
export type Motivo =
  | 'boton-sin-texto'
  | 'boton-sin-texto-con-spread'
  | 'campo-sin-etiqueta'
  | 'campo-solo-placeholder'
  | 'campo-con-spread'

const BOTONES = new Set(['button', 'Boton', 'Button'])
const CAMPOS = new Set(['input', 'select', 'textarea', 'Input', 'Textarea', 'Checkbox', 'Interruptor', 'CampoDeUnaLinea'])
const SIN_NOMBRE_NECESARIO = new Set(['hidden', 'submit', 'button', 'reset'])

type Atributos = { map: Map<string, string | true>; spread: boolean }

function atributos(el: ts.JsxOpeningElement | ts.JsxSelfClosingElement): Atributos {
  const map = new Map<string, string | true>()
  let spread = false
  for (const a of el.attributes.properties) {
    if (ts.isJsxSpreadAttribute(a)) {
      spread = true
      continue
    }
    const nombre = a.name.getText()
    let valor: string | true = true
    if (a.initializer) {
      if (ts.isStringLiteral(a.initializer)) valor = a.initializer.text
      else if (ts.isJsxExpression(a.initializer) && a.initializer.expression) valor = `{${a.initializer.expression.getText()}}`
    }
    map.set(nombre, valor)
  }
  return { map, spread }
}

const tagDe = (el: ts.JsxOpeningElement | ts.JsxSelfClosingElement): string => el.tagName.getText()

/** Una expresión que parece un ícono guardado en una variable (`{icono}`, `{Icon}`) o un elemento JSX suelto: no es texto. */
const PARECE_ICONO = /^(<|(?:icon|icono|glyph)\w*$)/i

/** ¿Algún hijo aporta un nombre? Una expresión (`{titulo}`, `{T.x}`) cuenta como texto salvo que parezca un ícono. */
function tieneTexto(nodo: ts.Node): boolean {
  if (!ts.isJsxElement(nodo)) return false
  for (const h of nodo.children) {
    if (ts.isJsxText(h) && h.getText().replace(/&nbsp;/g, ' ').trim()) return true
    if (ts.isJsxExpression(h) && h.expression) {
      const t = h.expression.getText().trim()
      if (t === "' '" || t === '" "') continue
      if (PARECE_ICONO.test(t)) continue
      return true
    }
    if (ts.isJsxElement(h)) {
      const a = atributos(h.openingElement).map
      if (a.has('aria-label') || a.has('aria-labelledby') || a.has('title')) return true
      if (tieneTexto(h)) return true
    }
    if (ts.isJsxFragment(h) && h.children.some((x) => ts.isJsxText(x) && x.getText().trim())) return true
  }
  return false
}

export function analizar(fuente: string, ruta: string): Hallazgo[] {
  const sf = ts.createSourceFile(ruta, fuente, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)

  // Componentes de este archivo que renderizan un <label> alrededor de sus hijos: lo que se pone adentro queda etiquetado.
  const envoltorios = new Set<string>(['label', 'Label', 'Etiqueta'])
  ts.forEachChild(sf, (n) => {
    if (ts.isFunctionDeclaration(n) && n.name && /<label\b/.test(n.getText()) && /children/.test(n.getText())) envoltorios.add(n.name.text)
  })

  const conLabelPara = new Set<string>()
  const buscar = (n: ts.Node): void => {
    if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) {
      const { map } = atributos(n)
      if (map.has('htmlFor')) conLabelPara.add(String(map.get('htmlFor')))
    }
    ts.forEachChild(n, buscar)
  }
  buscar(sf)

  const dentroDeLabel = (n: ts.Node): boolean => {
    for (let p: ts.Node | undefined = n.parent; p; p = p.parent) {
      if (ts.isJsxElement(p) && envoltorios.has(tagDe(p.openingElement))) return true
    }
    return false
  }

  const hallazgos: Hallazgo[] = []
  const recorrer = (n: ts.Node): void => {
    let apertura: ts.JsxOpeningElement | ts.JsxSelfClosingElement | null = null
    if (ts.isJsxElement(n)) apertura = n.openingElement
    else if (ts.isJsxSelfClosingElement(n)) apertura = n
    if (apertura) {
      const tag = tagDe(apertura)
      const esBoton = BOTONES.has(tag)
      const esCampo = CAMPOS.has(tag)
      if (esBoton || esCampo) {
        const { map, spread } = atributos(apertura)
        const nombrado = map.has('aria-label') || map.has('aria-labelledby') || map.has('title')
        let motivo: Motivo | null = null
        if (!nombrado) {
          if (esBoton) {
            if (!tieneTexto(n)) motivo = spread ? 'boton-sin-texto-con-spread' : 'boton-sin-texto'
          } else {
            const tipo = map.get('type')
            const id = map.get('id')
            const conLabel = (id !== undefined && conLabelPara.has(String(id))) || dentroDeLabel(n)
            const sinNombreNecesario = typeof tipo === 'string' && SIN_NOMBRE_NECESARIO.has(tipo)
            if (!conLabel && !sinNombreNecesario) {
              motivo = map.has('placeholder') ? 'campo-solo-placeholder' : spread ? 'campo-con-spread' : 'campo-sin-etiqueta'
            }
          }
        }
        if (motivo) {
          const linea = sf.getLineAndCharacterOfPosition(apertura.getStart()).line + 1
          hallazgos.push({ ruta, linea, tag, motivo, texto: apertura.getText().replace(/\s+/g, ' ').slice(0, 120) })
        }
      }
    }
    ts.forEachChild(n, recorrer)
  }
  recorrer(sf)
  return hallazgos
}
