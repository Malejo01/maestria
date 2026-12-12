/**
 * LS473 · Analizador de fuente: «label in name» (WCAG 2.5.3).
 *
 * Un control con texto visible y un `aria-label` que NO contiene ese texto no se puede nombrar por voz («clic en Guardar» no
 * encuentra un botón cuyo nombre es «Confirmar cambios»). Recorre un .tsx con el compilador de TypeScript y devuelve los elementos con
 * `aria-label` cuyo texto visible no está dentro del nombre.
 *
 * Qué entiende: textos literales, `{T.x.y}` resueltos contra `lib/textos` (el alias del `import ... from '@/lib/textos'` se sigue),
 * llamadas a funciones de textos (los argumentos que no se pueden saber valen su propio texto entre ⟦⟧, así «{nombre}» en lo visible coincide con «${nombre}» en el nombre),
 * plantillas y `+`. Lo que no puede resolver (un ternario, una variable) no se juzga: el elemento se cuenta como «no evaluable».
 * Se ignoran los hijos con `sr-only` (no son visibles) y se normaliza mayúsculas, acentos y espacios.
 */
import ts from 'typescript'

export type Hallazgo = { ruta: string; linea: number; tag: string; visible: string; nombre: string }
export type Resultado = { hallazgos: Hallazgo[]; evaluados: number; noEvaluables: number; sinJuzgar: string[] }

/** Lo que no se puede saber de la fuente (`{nombre}`) se marca con su propio texto entre ⟦⟧: el mismo nombre en el rótulo y en lo visible coincide. */
export const simbolo = (fuente: string): string => `⟦${fuente.replace(/\s+/g, '')}⟧`

/** Los controles que se nombran por voz. Un `section`, `nav` o `select` con aria-label no son «controles con texto visible»: su texto son otros controles u opciones. */
const CONTROLES = /^(a|button|summary|Link|Boton|Button|motion\.a|motion\.button|DropdownMenuItem|TabsTrigger|Tab)$/

type Textos = Record<string, unknown>

/** `const T = GRUPO.tareas` al principio del archivo: se sigue como si fuera el import. Se llena por archivo antes de analizar. */
let locales = new Map<string, unknown>()
/** Dentro de lo visible, una rama de ternario que no se puede resolver vale su propio texto (en el nombre, en cambio, deja el control sin juzgar). */
let enLoVisible = false
const rama = (e: ts.Expression, alias: Map<string, string>, textos: Textos): string[] | null =>
  resolver(e, alias, textos) ?? (enLoVisible ? [simbolo(e.getText())] : null)

export const normalizar = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[«»"'“”.…,:;!¡¿?]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

function aliasesDeTextos(sf: ts.SourceFile): Map<string, string> {
  const alias = new Map<string, string>()
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier) || st.moduleSpecifier.text !== '@/lib/textos') continue
    const nb = st.importClause?.namedBindings
    if (nb && ts.isNamedImports(nb)) for (const e of nb.elements) alias.set(e.name.text, (e.propertyName ?? e.name).text)
  }
  return alias
}

const LIMITE = 24

/** `undefined` / `null` como nombre: el control no lleva `aria-label` y se nombra por su contenido (no hay nada que comparar). */
const SIN_NOMBRE = '\u0000'

function producto(a: string[], b: string[]): string[] {
  const salida: string[] = []
  for (const x of a) for (const y of b) if (salida.length < LIMITE) salida.push(x + y)
  return salida
}

/** Resuelve una expresión a sus textos posibles (un ternario tiene dos; con «§» donde no se sabe), o `null` si no se puede. */
function resolver(e: ts.Expression, alias: Map<string, string>, textos: Textos): string[] | null {
  if (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isNonNullExpression(e)) return resolver(e.expression, alias, textos)
  if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) return [e.text]
  if ((ts.isIdentifier(e) && e.text === 'undefined') || e.kind === ts.SyntaxKind.NullKeyword) return [SIN_NOMBRE]
  // Un elemento (ícono, spinner) no es texto.
  if (ts.isJsxElement(e) || ts.isJsxSelfClosingElement(e) || ts.isJsxFragment(e)) return ['']
  if (ts.isConditionalExpression(e)) {
    const a = rama(e.whenTrue, alias, textos)
    const b = rama(e.whenFalse, alias, textos)
    return a && b ? [...a, ...b] : null
  }
  if (ts.isBinaryExpression(e) && e.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
    const b = resolver(e.right, alias, textos)
    return b ? [...b, ''] : null
  }
  if (ts.isBinaryExpression(e) && (e.operatorToken.kind === ts.SyntaxKind.BarBarToken || e.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken)) {
    const a = resolver(e.left, alias, textos)
    const b = resolver(e.right, alias, textos)
    return a && b ? [...a, ...b] : null
  }
  if (ts.isTemplateExpression(e)) {
    let salida = [e.head.text]
    for (const p of e.templateSpans) salida = producto(producto(salida, resolver(p.expression, alias, textos) ?? [simbolo(p.expression.getText())]), [p.literal.text])
    return salida
  }
  if (ts.isBinaryExpression(e) && e.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const a = resolver(e.left, alias, textos)
    const b = resolver(e.right, alias, textos)
    return a === null || b === null ? null : producto(a, b)
  }
  if (ts.isCallExpression(e)) {
    let funciones: unknown[]
    if (ts.isElementAccessExpression(e.expression) && !ts.isStringLiteral(e.expression.argumentExpression)) {
      const base = valorDe(e.expression.expression, alias, textos)
      funciones = base && typeof base === 'object' ? Object.values(base as Record<string, unknown>).filter((v) => typeof v === 'function') : []
    } else funciones = [valorDe(e.expression, alias, textos)]
    if (funciones.length === 0 || funciones.some((f) => typeof f !== 'function')) return null
    // Cada argumento puede tener varios valores posibles (un ternario): se prueban las combinaciones.
    let combos: unknown[][] = [[]]
    for (const a of e.arguments) {
      const r = ts.isExpression(a) ? resolver(a, alias, textos) : null
      const opciones = r ?? [simbolo(a.getText())]
      combos = combos.flatMap((c) => opciones.map((o) => [...c, o])).slice(0, LIMITE)
    }
    const salida: string[] = []
    for (const f of funciones as ((...x: unknown[]) => unknown)[]) {
      for (const c of combos) {
        try {
          const r = f(...c)
          if (typeof r === 'string') salida.push(r)
        } catch {
          /* una función de textos que no acepta ese argumento: esa combinación no se juzga */
        }
      }
    }
    return salida.length > 0 ? salida : null
  }
  // `T.orden.completo[opcion]`: no se sabe cuál, se prueban todos los de ese objeto.
  if (ts.isElementAccessExpression(e) && !ts.isStringLiteral(e.argumentExpression)) {
    const base = valorDe(e.expression, alias, textos)
    if (base && typeof base === 'object') {
      const todos = Object.values(base as Record<string, unknown>).filter((v): v is string => typeof v === 'string')
      return todos.length > 0 ? todos.slice(0, LIMITE) : null
    }
    return null
  }
  const valor = valorDe(e, alias, textos)
  return typeof valor === 'string' ? [valor] : null
}

function valorDe(e: ts.Expression, alias: Map<string, string>, textos: Textos): unknown {
  if (ts.isIdentifier(e)) {
    if (locales.has(e.text)) return locales.get(e.text)
    const real = alias.get(e.text)
    return real ? textos[real] : undefined
  }
  if (ts.isPropertyAccessExpression(e)) {
    const base = valorDe(e.expression, alias, textos)
    return base && typeof base === 'object' ? (base as Record<string, unknown>)[e.name.text] : undefined
  }
  if (ts.isElementAccessExpression(e) && ts.isStringLiteral(e.argumentExpression)) {
    const base = valorDe(e.expression, alias, textos)
    return base && typeof base === 'object' ? (base as Record<string, unknown>)[e.argumentExpression.text] : undefined
  }
  return undefined
}

const esSrOnly = (el: ts.JsxOpeningElement | ts.JsxSelfClosingElement): boolean =>
  el.attributes.properties.some((a) => ts.isJsxAttribute(a) && a.name.getText() === 'className' && /\bsr-only\b/.test(a.initializer?.getText() ?? ''))

/** Los textos visibles posibles de los hijos, o `null` si algún hijo no se puede resolver. `['']` si no hay texto. */
function textoVisible(nodo: ts.JsxElement, alias: Map<string, string>, textos: Textos): string[] | null {
  let salida = ['']
  for (const h of nodo.children) {
    if (ts.isJsxText(h)) salida = producto(salida, [` ${h.getText().replace(/&nbsp;/g, ' ')}`])
    else if (ts.isJsxExpression(h)) {
      if (!h.expression) continue
      // Un ícono o un elemento suelto no aporta texto.
      if (ts.isJsxElement(h.expression) || ts.isJsxSelfClosingElement(h.expression)) continue
      enLoVisible = true
      const r = resolver(h.expression, alias, textos) ?? [simbolo(h.expression.getText())]
      enLoVisible = false
      salida = producto(salida, r.map((x) => ` ${x}`))
    } else if (ts.isJsxElement(h)) {
      if (esSrOnly(h.openingElement)) continue
      const r = textoVisible(h, alias, textos)
      if (r === null) return null
      salida = producto(salida, r.map((x) => ` ${x}`))
    }
  }
  return salida.map((x) => x.trim())
}

export function analizarEtiquetas(ruta: string, fuente: string, textos: Textos): Resultado {
  const sf = ts.createSourceFile(ruta, fuente, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const alias = aliasesDeTextos(sf)
  locales = new Map()
  for (const st of sf.statements) {
    if (!ts.isVariableStatement(st)) continue
    for (const d of st.declarationList.declarations) {
      if (!ts.isIdentifier(d.name) || !d.initializer) continue
      const v = valorDe(d.initializer, alias, textos)
      if (v !== undefined && v !== null && typeof v !== 'function') locales.set(d.name.text, v)
    }
  }
  const res: Resultado = { hallazgos: [], evaluados: 0, noEvaluables: 0, sinJuzgar: [] }
  const visitar = (n: ts.Node) => {
    if (ts.isJsxElement(n) && CONTROLES.test(n.openingElement.tagName.getText())) {
      const attr = n.openingElement.attributes.properties.find(
        (a): a is ts.JsxAttribute => ts.isJsxAttribute(a) && a.name.getText() === 'aria-label',
      )
      if (attr?.initializer) {
        const exp = ts.isStringLiteral(attr.initializer) ? attr.initializer : ts.isJsxExpression(attr.initializer) ? attr.initializer.expression : undefined
        const nombre = exp ? resolver(exp, alias, textos) : null
        const visible = nombre === null ? null : textoVisible(n, alias, textos)
        if (nombre === null || visible === null) {
          res.noEvaluables++
          res.sinJuzgar.push(`${ruta}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`)
        }
        else {
          // Sin texto visible (sólo ícono) o con una parte que no se sabe: no hay nada que comparar.
          const vistos = visible.map(normalizar).filter((v) => v !== '')
          if (vistos.length > 0) {
            res.evaluados++
            // Cada nombre posible tiene que contener alguno de los textos visibles posibles (un ternario en cada lado se corresponde por condición).
            for (const candidato of nombre) {
              if (candidato === SIN_NOMBRE) continue
              if (!vistos.some((v) => normalizar(candidato).includes(v))) {
                res.hallazgos.push({ ruta, linea: sf.getLineAndCharacterOfPosition(n.getStart()).line + 1, tag: n.openingElement.tagName.getText(), visible: visible.join(' | '), nombre: candidato })
              }
            }
          }
        }
      }
    }
    ts.forEachChild(n, visitar)
  }
  visitar(sf)
  return res
}

/**
 * LS473 · Controles con texto genérico («Ver», «Editar», «Borrar»…) repetidos dentro de una lista (`.map(...)`) sin un nombre accesible
 * que diga de qué ítem son (WCAG 2.4.4). Un lector de pantalla que lista los botones lee «Editar, Editar, Editar».
 *
 * Genérico = el texto visible, normalizado, es una de estas palabras sueltas. Con `aria-label`, `aria-labelledby` o un `aria-describedby`
 * no alcanza para el nombre pero sí lo dice el rótulo: sólo se aceptan los dos primeros.
 */
export const GENERICOS = new Set(
  [
    'ver', 'abrir', 'mas', 'editar', 'borrar', 'eliminar', 'quitar', 'ver todas', 'ver todos', 'ver mas', 'ver detalle', 'detalle',
    'reintentar', 'copiar', 'cerrar', 'reabrir', 'mandar', 'aprobar', 'revisar', 'imprimir', 'descargar', 'guardar', 'archivar',
    'duplicar', 'compartir', 'enviar', 'volver', 'probar de nuevo', 'cambiar', 'agregar', 'sumar', 'activar', 'desactivar',
  ].map(normalizar),
)

const CONTROLES_DE_LISTA = /^(a|button|Link|Boton|Button|motion\.a|motion\.button|DropdownMenuItem)$/

const tieneAtributo = (el: ts.JsxOpeningElement | ts.JsxSelfClosingElement, nombres: string[]): boolean =>
  el.attributes.properties.some((a) => ts.isJsxSpreadAttribute(a) || (ts.isJsxAttribute(a) && nombres.includes(a.name.getText())))

export type Generico = { ruta: string; linea: number; tag: string; texto: string }

export function genericosEnListas(ruta: string, fuente: string, textos: Textos): Generico[] {
  const sf = ts.createSourceFile(ruta, fuente, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const alias = aliasesDeTextos(sf)
  locales = new Map()
  for (const st of sf.statements) {
    if (!ts.isVariableStatement(st)) continue
    for (const d of st.declarationList.declarations) {
      if (!ts.isIdentifier(d.name) || !d.initializer) continue
      const v = valorDe(d.initializer, alias, textos)
      if (v !== undefined && v !== null && typeof v !== 'function') locales.set(d.name.text, v)
    }
  }
  const salida: Generico[] = []
  const dentroDeMap = (n: ts.Node): boolean => {
    for (let p: ts.Node | undefined = n.parent; p; p = p.parent) {
      if (ts.isCallExpression(p) && ts.isPropertyAccessExpression(p.expression) && ['map', 'flatMap'].includes(p.expression.name.text)) return true
    }
    return false
  }
  const visitar = (n: ts.Node) => {
    if (ts.isJsxElement(n) && CONTROLES_DE_LISTA.test(n.openingElement.tagName.getText()) && dentroDeMap(n)) {
      // El `Boton asChild` + `<Link aria-label>` hijo: el nombre lo pone el hijo; se mira el elemento que lleva el texto.
      const visibles = textoVisible(n, alias, textos)
      const nombrado = tieneAtributo(n.openingElement, ['aria-label', 'aria-labelledby'])
      if (visibles && !nombrado && visibles.some((v) => GENERICOS.has(normalizar(v)))) {
        salida.push({ ruta, linea: sf.getLineAndCharacterOfPosition(n.getStart()).line + 1, tag: n.openingElement.tagName.getText(), texto: visibles.join(' | ') })
      }
    }
    ts.forEachChild(n, visitar)
  }
  visitar(sf)
  return salida
}
