/**
 * LS392 · Analizador de fuente: los `fetch(` de los client components que no miran la respuesta o no atrapan el error de red.
 *
 * Cada `fetch(` de un archivo `'use client'` tiene que:
 *  - mirar la respuesta: la función que lo contiene lee `.ok` o `.status` (en cualquier parte), o pasa la respuesta a otra función
 *    que lo hace (no se rastrea: esos casos van a la lista de excepciones con su motivo);
 *  - atrapar el error de red: estar dentro del `try` de un `try/catch`, o encadenar `.catch(...)`.
 *
 * Los `fetch` que pasan por `pedirJson` (lib/pedir-json.ts) no se ven acá: ese helper ya hace las dos cosas.
 */
import ts from 'typescript'

export type Hallazgo = { ruta: string; linea: number; funcion: string; sinOk: boolean; sinCatch: boolean; catchMudo: boolean; texto: string }

const esUseClient = (sf: ts.SourceFile): boolean => {
  for (const st of sf.statements) {
    if (ts.isExpressionStatement(st) && ts.isStringLiteral(st.expression)) {
      if (st.expression.text === 'use client') return true
      continue
    }
    break
  }
  return false
}

const esFetch = (n: ts.CallExpression): boolean => {
  const e = n.expression
  if (ts.isIdentifier(e)) return e.text === 'fetch'
  // window.fetch / globalThis.fetch
  return ts.isPropertyAccessExpression(e) && e.name.text === 'fetch' && ts.isIdentifier(e.expression) && ['window', 'globalThis'].includes(e.expression.text)
}

const esFuncion = (n: ts.Node): n is ts.FunctionLikeDeclaration => ts.isFunctionDeclaration(n) || ts.isFunctionExpression(n) || ts.isArrowFunction(n) || ts.isMethodDeclaration(n)

function funcionDe(n: ts.Node): ts.FunctionLikeDeclaration | null {
  for (let p = n.parent; p; p = p.parent) if (esFuncion(p)) return p
  return null
}

function nombreDe(f: ts.FunctionLikeDeclaration | null): string {
  if (!f) return '(módulo)'
  if (f.name && ts.isIdentifier(f.name)) return f.name.text
  const p = f.parent
  if (p && ts.isVariableDeclaration(p) && ts.isIdentifier(p.name)) return p.name.text
  if (p && ts.isPropertyAssignment(p) && ts.isIdentifier(p.name)) return p.name.text
  return '(anónima)'
}

function leeOk(nodo: ts.Node): boolean {
  let hay = false
  const ir = (n: ts.Node): void => {
    if (hay) return
    if (ts.isPropertyAccessExpression(n) && ['ok', 'status'].includes(n.name.text)) hay = true
    // `res?.ok`, `r['ok']`
    else if (ts.isElementAccessExpression(n) && ts.isStringLiteral(n.argumentExpression) && ['ok', 'status'].includes(n.argumentExpression.text)) hay = true
    else ts.forEachChild(n, ir)
  }
  ir(nodo)
  return hay
}

/** `si`: lo atrapa un catch con algo adentro; `mudo`: el catch está vacío (se traga el error sin avisar); `no`: nadie lo atrapa. */
function atrapaElError(llamada: ts.CallExpression): 'si' | 'mudo' | 'no' {
  const vacio = (c: ts.Node | undefined): boolean => {
    if (!c) return false
    if (ts.isCatchClause(c)) return c.block.statements.length === 0
    if (ts.isArrowFunction(c) || ts.isFunctionExpression(c)) return ts.isBlock(c.body) ? c.body.statements.length === 0 : false
    return false
  }
  let hijo: ts.Node = llamada
  for (let p = llamada.parent; p; hijo = p, p = p.parent) {
    if (ts.isTryStatement(p) && p.catchClause && hijo === p.tryBlock) return vacio(p.catchClause) ? 'mudo' : 'si'
    // fetch(...).catch(...) o fetch(...).then(...).catch(...): una cadena de llamadas que termina en .catch
    if (ts.isPropertyAccessExpression(p) && p.expression === hijo && p.name.text === 'catch') {
      const llamadaCatch = p.parent
      return ts.isCallExpression(llamadaCatch) && vacio(llamadaCatch.arguments[0]) ? 'mudo' : 'si'
    }
    if (esFuncion(p)) {
      // Un fetch dentro de un callback `.then(async () => ...)` hereda lo que atrape la cadena: se sigue subiendo.
      const q = p.parent
      if (!(q && ts.isCallExpression(q) && q.arguments.includes(p as ts.Expression))) return 'no'
    }
  }
  return 'no'
}

/** ¿La llamada devuelve el `Response` crudo (`return fetch(...)`, `=> fetch(...)`, `return await fetch(...)`)? Entonces quien la llama mira `.ok` y atrapa el error. */
function devuelveElResponse(llamada: ts.CallExpression): boolean {
  let n: ts.Node = llamada
  while (n.parent && (ts.isAwaitExpression(n.parent) || ts.isParenthesizedExpression(n.parent))) n = n.parent
  const p = n.parent
  if (!p) return false
  if (ts.isReturnStatement(p)) return true
  // `() => fetch(...)` devuelve el Response a quien llama a esa función; pero un callback de `.then(() => fetch(...))` no: ahí manda la cadena.
  return ts.isArrowFunction(p) && p.body === n && !(p.parent && ts.isCallExpression(p.parent) && p.parent.arguments.includes(p))
}

export function hallazgosDeFetch(ruta: string, fuente: string, opciones: { ignorarLaDirectiva?: boolean } = {}): Hallazgo[] {
  const sf = ts.createSourceFile(ruta, fuente, ts.ScriptTarget.Latest, true, ruta.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  if (!opciones.ignorarLaDirectiva && !esUseClient(sf)) return []
  const salida: Hallazgo[] = []
  const ir = (n: ts.Node): void => {
    if (ts.isCallExpression(n) && esFetch(n) && !devuelveElResponse(n)) {
      const f = funcionDe(n)
      // Un fetch en un callback (`.then(async () => …)`): la función que cuenta para `.ok` es la que contiene todo el pedido.
      let contenedora = f
      while (contenedora && contenedora.parent && ts.isCallExpression(contenedora.parent) && contenedora.parent.arguments.includes(contenedora as ts.Expression)) {
        contenedora = funcionDe(contenedora.parent) ?? contenedora
        break
      }
      const sinOk = !leeOk(contenedora ?? sf)
      const atrapa = atrapaElError(n)
      const sinCatch = atrapa === 'no'
      const catchMudo = atrapa === 'mudo'
      if (sinOk || sinCatch || catchMudo) {
        salida.push({ ruta, linea: sf.getLineAndCharacterOfPosition(n.getStart()).line + 1, funcion: nombreDe(f), sinOk, sinCatch, catchMudo, texto: n.getText().slice(0, 80).replace(/\s+/g, ' ') })
      }
    }
    ts.forEachChild(n, ir)
  }
  ir(sf)
  return salida
}

/** ¿El archivo tiene la directiva `'use client'`? */
export function esArchivoCliente(ruta: string, fuente: string): boolean {
  return esUseClient(ts.createSourceFile(ruta, fuente, ts.ScriptTarget.Latest, true, ruta.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS))
}

/** Los módulos que este archivo importa de verdad (sin `import type`), como especificadores sin resolver. */
export function importsDe(ruta: string, fuente: string): string[] {
  const sf = ts.createSourceFile(ruta, fuente, ts.ScriptTarget.Latest, true, ruta.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const salida: string[] = []
  const ir = (n: ts.Node): void => {
    if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier)) {
      const c = n.importClause
      const soloTipos = c?.isTypeOnly || (c && !c.name && c.namedBindings && ts.isNamedImports(c.namedBindings) && c.namedBindings.elements.length > 0 && c.namedBindings.elements.every((e) => e.isTypeOnly))
      if (!soloTipos) salida.push(n.moduleSpecifier.text)
    } else if (ts.isExportDeclaration(n) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier) && !n.isTypeOnly) {
      salida.push(n.moduleSpecifier.text)
    } else if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && n.arguments[0] && ts.isStringLiteral(n.arguments[0])) {
      salida.push(n.arguments[0].text) // import('...') dinámico
    }
    ts.forEachChild(n, ir)
  }
  ir(sf)
  return salida
}
