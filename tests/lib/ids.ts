/**
 * LS438 · Analizador de ids literales. Devuelve cada `id`, `htmlFor`, `aria-describedby`, `aria-labelledby`, `aria-controls`,
 * `aria-owns` o `aria-errormessage` cuyo valor lleva un literal de texto (también dentro de un condicional: `a ? 'x' : 'y'`),
 * y marca si está dentro de una función que se repite (`.map(...)`, `.flatMap(...)`).
 */
import ts from 'typescript'

export const ATRIBUTOS_DE_ID = ['id', 'htmlFor', 'aria-describedby', 'aria-labelledby', 'aria-controls', 'aria-owns', 'aria-errormessage'] as const

export interface IdLiteral {
  atributo: string
  valor: string
  linea: number
  enLista: boolean
}

export function idsLiterales(texto: string, archivo = 'x.tsx'): IdLiteral[] {
  const sf = ts.createSourceFile(archivo, texto, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const salida: IdLiteral[] = []
  const enLista = (n: ts.Node): boolean => {
    for (let p: ts.Node | undefined = n.parent; p; p = p.parent) {
      if ((ts.isArrowFunction(p) || ts.isFunctionExpression(p)) && p.parent && ts.isCallExpression(p.parent)) {
        const f = p.parent.expression
        if (ts.isPropertyAccessExpression(f) && ['map', 'flatMap'].includes(f.name.text)) return true
      }
    }
    return false
  }
  const visitar = (n: ts.Node) => {
    if (ts.isJsxAttribute(n) && (ATRIBUTOS_DE_ID as readonly string[]).includes(n.name.getText()) && n.initializer) {
      const literales: string[] = []
      const buscar = (x: ts.Node): void => {
        if (ts.isStringLiteral(x) || ts.isNoSubstitutionTemplateLiteral(x)) {
          if (x.text.trim()) literales.push(x.text)
        } else if (ts.isTemplateExpression(x) || ts.isCallExpression(x)) {
          // con `${…}` o armado por una función ya se arma con algo propio de cada instancia
        } else if (ts.isConditionalExpression(x)) {
          buscar(x.whenTrue)
          buscar(x.whenFalse)
        } else if (ts.isBinaryExpression(x) && [ts.SyntaxKind.EqualsEqualsToken, ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken].includes(x.operatorToken.kind)) {
          // una comparación no es un id
        } else ts.forEachChild(x, buscar)
      }
      buscar(n.initializer)
      const linea = sf.getLineAndCharacterOfPosition(n.getStart()).line + 1
      for (const valor of literales) salida.push({ atributo: n.name.getText(), valor, linea, enLista: enLista(n) })
    }
    ts.forEachChild(n, visitar)
  }
  visitar(sf)
  return salida
}
