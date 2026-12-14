/**
 * LS442 · Un `useEffect` que pide algo y después hace `setX(...)` tiene que poder cancelarse al desmontar (un `return () => …`,
 * un `AbortController` o una marca de «cancelado»): si no, la respuesta tardía pisa la pantalla a la que se navegó.
 * Devuelve la línea de cada efecto que pide y guarda estado sin ninguna de las tres.
 */
import ts from 'typescript'

export function efectosSinLimpieza(texto: string, archivo = 'x.tsx'): number[] {
  const sf = ts.createSourceFile(archivo, texto, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const lineas: number[] = []
  const visitar = (n: ts.Node) => {
    if (ts.isCallExpression(n) && n.expression.getText() === 'useEffect' && n.arguments[0] && (ts.isArrowFunction(n.arguments[0]) || ts.isFunctionExpression(n.arguments[0]))) {
      const t = n.arguments[0].getText()
      if (/\b(fetch|pedirJson|fetchCompartido)\(/.test(t) && /\bset[A-Z]\w*\(/.test(t) && !/return\s*\(\)\s*=>|return\s+function|\.abort\(|cancelad|AbortController/.test(t)) {
        lineas.push(sf.getLineAndCharacterOfPosition(n.getStart()).line + 1)
      }
    }
    ts.forEachChild(n, visitar)
  }
  visitar(sf)
  return lineas
}
