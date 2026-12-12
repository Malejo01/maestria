/**
 * LS454 · Analizador de fuente: los manejadores de un client component que mandan algo al servidor (POST, PUT, PATCH o DELETE) y
 * no se protegen del segundo clic.
 *
 * Un manejador `async` está protegido si, ANTES de su primer `await`, hace una de estas cosas (en el mismo evento, no en un efecto):
 *  - marca un estado de «en curso»: `setX(true)`, `setX('guardando')`, `setX(id)`, o `ref.current = …`;
 *  - o pasa por `enviar(…)` / `correr(…)` (hooks/use-envio-unico.ts), que traba con una ref.
 * Un `setError(null)` o un `setMensaje('')` no cuentan: limpian un aviso, no traban nada. Tampoco `ref.current = false` ni `setX('')`:
 * sueltan o vacían, no traban.
 *
 * Lo que no se ve (límites): que el botón esté de verdad `disabled={…}` con ese estado (eso lo prueba cada test de doble clic), y los
 * manejadores que mandan por otra función (se miran donde está el `fetch` o el `pedirJson`).
 */
import ts from 'typescript'

export type SinGuardia = { ruta: string; linea: number; funcion: string }

const METODOS_QUE_ESCRIBEN = /method:\s*['"](POST|PUT|PATCH|DELETE)['"]/
const SETTER_DE_AVISO = /^set(Error|Mensaje|Aviso|Texto|Fallo|Toast|Copiado|Resultado)/

/** Lo que suelta o limpia en vez de trabar: false, null, undefined, 0 o un texto vacío. */
function esVacio(a: ts.Expression): boolean {
  return (
    a.kind === ts.SyntaxKind.NullKeyword ||
    a.kind === ts.SyntaxKind.FalseKeyword ||
    (ts.isIdentifier(a) && a.text === 'undefined') ||
    ((ts.isStringLiteral(a) || ts.isNoSubstitutionTemplateLiteral(a)) && a.text === '') ||
    (ts.isNumericLiteral(a) && Number(a.text) === 0)
  )
}

const esAsync = (n: ts.FunctionLikeDeclaration) => Boolean(ts.getCombinedModifierFlags(n) & ts.ModifierFlags.Async)

function nombreDe(f: ts.FunctionLikeDeclaration): string {
  if (f.name && ts.isIdentifier(f.name)) return f.name.text
  const p = f.parent
  if (p && ts.isVariableDeclaration(p) && ts.isIdentifier(p.name)) return p.name.text
  if (p && ts.isCallExpression(p) && ts.isIdentifier(p.expression)) return `(argumento de ${p.expression.text})`
  return '(anónima)'
}

/** ¿Hay, antes del primer `await`, algo que trabe un segundo clic? */
function trabaAntesDelAwait(f: ts.FunctionLikeDeclaration): boolean {
  let trabo = false
  let fin = Infinity
  const buscarAwait = (n: ts.Node) => {
    if (ts.isAwaitExpression(n) && n.getStart() < fin) fin = n.getStart()
    if (n !== f && (ts.isFunctionLike(n) && n !== f)) return
    ts.forEachChild(n, buscarAwait)
  }
  if (f.body) ts.forEachChild(f.body, buscarAwait)
  const mirar = (n: ts.Node) => {
    if (n.getStart() >= fin) return
    if (ts.isFunctionLike(n) && n !== f) return
    if (ts.isCallExpression(n)) {
      const e = n.expression
      if (ts.isIdentifier(e) && /^(enviar|correr)$/.test(e.text)) trabo = true
      if (ts.isIdentifier(e) && /^set[A-Z]/.test(e.text) && !SETTER_DE_AVISO.test(e.text) && n.arguments.length === 1) {
        const a = n.arguments[0]
        const nulo = esVacio(a)
        if (!nulo) trabo = true
      }
    }
    if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isPropertyAccessExpression(n.left) && n.left.name.text === 'current' && !esVacio(n.right)) trabo = true
    ts.forEachChild(n, mirar)
  }
  if (f.body) ts.forEachChild(f.body, mirar)
  return trabo
}

export function manejadoresSinGuardia(ruta: string, fuente: string): SinGuardia[] {
  const sf = ts.createSourceFile(ruta, fuente, ts.ScriptTarget.Latest, true, ruta.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const salida: SinGuardia[] = []
  const visitar = (n: ts.Node) => {
    const pasaPorElHook = n.parent && ts.isCallExpression(n.parent) && ts.isIdentifier(n.parent.expression) && /^(enviar|correr)$/.test(n.parent.expression.text)
    if ((ts.isFunctionDeclaration(n) || ts.isArrowFunction(n) || ts.isFunctionExpression(n)) && n.body && esAsync(n) && !pasaPorElHook) {
      if (METODOS_QUE_ESCRIBEN.test(n.getText(sf)) && !trabaAntesDelAwait(n)) {
        salida.push({ ruta, linea: sf.getLineAndCharacterOfPosition(n.getStart()).line + 1, funcion: nombreDe(n) })
      }
    }
    ts.forEachChild(n, visitar)
  }
  visitar(sf)
  return salida
}
