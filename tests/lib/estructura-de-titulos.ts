/**
 * LS339 · Estructura de títulos de una página, leída de la fuente.
 *
 * Parte del `page.tsx` y recorre su JSX en orden, entrando en los componentes propios que usa (los que se importan de `@/…` o de una
 * ruta relativa, o se declaran en el mismo archivo). Devuelve los títulos que dibuja, en orden: `h1`…`h6`, `TituloEntrada` (un h1) y
 * los componentes con nivel configurable que el repo conoce (`EstadoVacio nivel`, `RepasarHoy nivelTitulo`).
 *
 * Es una aproximación honesta, no el DOM: un título bajo `cond && …`, un ternario o un `.map` se marca `condicional` (puede no estar), no
 * se sigue lo que llega por `children` de componentes de otros archivos más allá de lo que se escribe en la página, y los diálogos y
 * menús (que se abren sobre la página) no cuentan. Lo que no se puede resolver queda en `sinResolver`.
 */
import ts from 'typescript'

export type Titulo = { nivel: number; archivo: string; linea: number; condicional: boolean }
export type Estructura = { titulos: Titulo[]; sinResolver: string[]; redirige: boolean }
export type Lector = (ruta: string) => string | null

const SUPERPUESTOS = /^(Dialog|AlertDialog|Popover|DropdownMenu|Tooltip|Sheet)/
const PROFUNDIDAD_MAXIMA = 8

type Importado = { archivo: string; nombre: string }

function resolverArchivo(desde: string, especificador: string, leer: Lector): string | null {
  let base: string
  if (especificador.startsWith('@/')) base = especificador.slice(2)
  else if (especificador.startsWith('.')) {
    const partes = desde.split('/').slice(0, -1)
    for (const p of especificador.split('/')) {
      if (p === '.') continue
      if (p === '..') partes.pop()
      else partes.push(p)
    }
    base = partes.join('/')
  } else return null
  for (const c of [`${base}.tsx`, `${base}/index.tsx`]) if (leer(c) !== null) return c
  return null
}

function importsDe(sf: ts.SourceFile, archivo: string, leer: Lector): Map<string, Importado> {
  const mapa = new Map<string, Importado>()
  for (const s of sf.statements) {
    if (!ts.isImportDeclaration(s) || !ts.isStringLiteral(s.moduleSpecifier) || !s.importClause) continue
    const destino = resolverArchivo(archivo, s.moduleSpecifier.text, leer)
    if (!destino) continue
    const c = s.importClause
    if (c.name) mapa.set(c.name.text, { archivo: destino, nombre: 'default' })
    if (c.namedBindings && ts.isNamedImports(c.namedBindings)) {
      for (const e of c.namedBindings.elements) mapa.set(e.name.text, { archivo: destino, nombre: (e.propertyName ?? e.name).text })
    }
  }
  // `const X = dynamic(() => import('…').then((m) => m.X))`: es el mismo componente, cargado después.
  for (const s of sf.statements) {
    if (!ts.isVariableStatement(s)) continue
    for (const d of s.declarationList.declarations) {
      if (!ts.isIdentifier(d.name) || !d.initializer) continue
      const texto = d.initializer.getText()
      const m = /^dynamic\(\s*\(\)\s*=>\s*import\(\s*['"]([^'"]+)['"]\s*\)(?:\.then\(\s*\(?\s*\w+\s*\)?\s*=>\s*\w+\.(\w+)\s*\))?/.exec(texto)
      if (!m) continue
      const destino = resolverArchivo(archivo, m[1], leer)
      if (destino) mapa.set(d.name.text, { archivo: destino, nombre: m[2] ?? 'default' })
    }
  }
  return mapa
}

/** La declaración de nivel superior con ese nombre (función, constante con función, o la exportada por defecto). */
function declaracion(sf: ts.SourceFile, nombre: string): ts.Node | null {
  for (const s of sf.statements) {
    if (ts.isFunctionDeclaration(s)) {
      const esDefault = s.modifiers?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword)
      if ((s.name && s.name.text === nombre) || (nombre === 'default' && esDefault)) return s
    }
    if (ts.isVariableStatement(s)) {
      for (const d of s.declarationList.declarations) if (ts.isIdentifier(d.name) && d.name.text === nombre && d.initializer) return d.initializer
    }
    if (nombre === 'default' && ts.isExportAssignment(s)) return s.expression
  }
  return null
}

const atributo = (el: ts.JsxOpeningElement | ts.JsxSelfClosingElement, nombre: string): ts.JsxAttribute | undefined =>
  el.attributes.properties.find((a): a is ts.JsxAttribute => ts.isJsxAttribute(a) && a.name.getText() === nombre)

const textoDe = (a: ts.JsxAttribute | undefined): string | null => {
  if (!a?.initializer) return null
  if (ts.isStringLiteral(a.initializer)) return a.initializer.text
  if (ts.isJsxExpression(a.initializer) && a.initializer.expression) {
    const e = a.initializer.expression
    if (ts.isStringLiteral(e) || ts.isNumericLiteral(e)) return e.text
  }
  return null
}

export function estructuraDeTitulos(pagina: string, leer: Lector): Estructura {
  const titulos: Titulo[] = []
  const sinResolver: string[] = []
  const cache = new Map<string, ts.SourceFile>()
  const fuente = (archivo: string): ts.SourceFile | null => {
    if (cache.has(archivo)) return cache.get(archivo)!
    const t = leer(archivo)
    if (t === null) return null
    const sf = ts.createSourceFile(archivo, t, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
    cache.set(archivo, sf)
    return sf
  }

  function recorrer(nodo: ts.Node, sf: ts.SourceFile, archivo: string, imports: Map<string, Importado>, enCurso: string[], condicional: boolean): void {
    let cond = condicional
    if (ts.isConditionalExpression(nodo) || (ts.isBinaryExpression(nodo) && (nodo.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken || nodo.operatorToken.kind === ts.SyntaxKind.BarBarToken))) cond = true
    // Un `if` o un `switch` deja caminos alternativos (un `return` temprano de carga, de error o de «no existe»); un atributo (`fallback={…}`) es otro estado.
    if (ts.isIfStatement(nodo) || ts.isSwitchStatement(nodo) || ts.isJsxAttribute(nodo)) cond = true
    if (ts.isCallExpression(nodo) && ts.isPropertyAccessExpression(nodo.expression) && nodo.expression.name.text === 'map') cond = true

    let apertura: ts.JsxOpeningElement | ts.JsxSelfClosingElement | null = null
    if (ts.isJsxElement(nodo)) apertura = nodo.openingElement
    else if (ts.isJsxSelfClosingElement(nodo)) apertura = nodo

    if (apertura) {
      const tag = apertura.tagName.getText()
      if (SUPERPUESTOS.test(tag)) return
      const linea = sf.getLineAndCharacterOfPosition(apertura.getStart()).line + 1
      const poner = (nivel: number) => titulos.push({ nivel, archivo, linea, condicional: cond })
      if (/^h[1-6]$/.test(tag)) poner(Number(tag[1]))
      else if (tag === 'TituloEntrada') poner(Number(textoDe(atributo(apertura, 'nivel')) ?? 1))
      else if (tag === 'EstadoVacio') {
        const n = textoDe(atributo(apertura, 'nivel')) ?? 'h2'
        if (/^h[1-6]$/.test(n)) poner(Number(n[1]))
      } else if (tag === 'RepasarHoy') poner(Number(textoDe(atributo(apertura, 'nivelTitulo')) ?? 2))
      else {
        const destino = imports.get(tag)
        const local = !destino && declaracion(sf, tag) ? { archivo, nombre: tag } : null
        const objetivo = destino ?? local
        if (objetivo) {
          const clave = `${objetivo.archivo}#${objetivo.nombre}`
          if (!enCurso.includes(clave) && enCurso.length < PROFUNDIDAD_MAXIMA) entrar(objetivo, [...enCurso, clave], cond)
        }
      }
    }
    ts.forEachChild(nodo, (h) => recorrer(h, sf, archivo, imports, enCurso, cond))
  }

  function entrar(o: Importado, enCurso: string[], condicional: boolean): void {
    const sf = fuente(o.archivo)
    if (!sf) {
      sinResolver.push(o.archivo)
      return
    }
    const d = declaracion(sf, o.nombre)
    if (!d) {
      sinResolver.push(`${o.archivo}#${o.nombre}`)
      return
    }
    recorrer(d, sf, o.archivo, importsDe(sf, o.archivo, leer), enCurso, condicional)
  }

  entrar({ archivo: pagina, nombre: 'default' }, [`${pagina}#default`], false)
  // Una página que sólo redirige no dibuja nada: no necesita títulos.
  const redirige = titulos.length === 0 && /\b(permanentRedirect|redirect)\(/.test(leer(pagina) ?? '')
  return { titulos, sinResolver, redirige }
}

export type Problema = { tipo: 'sin-h1' | 'h1-condicional' | 'varios-h1' | 'salto' | 'h1-tarde'; detalle: string }

/**
 * Lo que una página debería cumplir: un h1 que no dependa de un estado, no más de uno de ésos, el h1 antes que cualquier título más
 * bajo, y ningún salto hacia abajo de más de un nivel. Una página con todos sus h1 condicionales (cada estado trae el suyo) sólo se
 * acepta con una excepción que lo explique.
 */
export function problemasDeTitulos(e: Estructura): Problema[] {
  const salida: Problema[] = []
  const h1 = e.titulos.filter((t) => t.nivel === 1)
  if (h1.length === 0 && !e.redirige) salida.push({ tipo: 'sin-h1', detalle: 'ningún h1' })
  const fijos = h1.filter((t) => !t.condicional)
  if (h1.length > 0 && fijos.length === 0) salida.push({ tipo: 'h1-condicional', detalle: `todos los h1 dependen de un estado (${h1.length}): ${h1.map((t) => `${t.archivo}:${t.linea}`).join(', ')}` })
  if (fijos.length > 1) salida.push({ tipo: 'varios-h1', detalle: `${fijos.length} h1 incondicionales: ${fijos.map((t) => `${t.archivo}:${t.linea}`).join(', ')}` })
  const primero = e.titulos[0]
  if (primero && !primero.condicional && primero.nivel > 1 && h1.length > 0) salida.push({ tipo: 'h1-tarde', detalle: `empieza con h${primero.nivel} (${primero.archivo}:${primero.linea}) y el h1 viene después` })
  let previo = 0
  for (const t of e.titulos) {
    if (previo > 0 && t.nivel > previo + 1) salida.push({ tipo: 'salto', detalle: `h${previo} → h${t.nivel} en ${t.archivo}:${t.linea}` })
    previo = t.nivel
  }
  return salida
}
