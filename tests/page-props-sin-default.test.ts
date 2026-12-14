import { describe, it, expect } from 'vitest'
import ts from 'typescript'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

/**
 * LS501 · Las props de una `page.tsx` o un `layout.tsx` no llevan valor por defecto en el parámetro.
 *
 * `({ searchParams }: {…} = {})` vuelve el tipo del parámetro `{…} | undefined`, y `next build --webpack` lo rechaza
 * (no cumple `PageProps`). Turbopack no lo marca, pero es un error real del contrato de Next. Un test que llama a la
 * página manda `{}` o `{ searchParams: Promise.resolve({}) }`. (Un valor por defecto de una propiedad dentro de la
 * desestructuración, `({ searchParams = … })`, no cambia el tipo del parámetro y sí se permite.)
 */
const RAIZ = process.cwd()

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) return n === 'node_modules' || n === '.next' ? [] : archivos(p)
    return /^(page|layout)\.tsx$/.test(n) ? [p] : []
  })
}

/** Los parámetros con valor por defecto de la función exportada por defecto. */
export function parametrosConDefault(fuente: string, nombre = 'x.tsx'): string[] {
  const sf = ts.createSourceFile(nombre, fuente, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const salida: string[] = []
  const funciones = new Map<string, ts.FunctionLikeDeclaration>()
  let exportada: ts.FunctionLikeDeclaration | null = null
  let nombreExportado: string | null = null
  for (const s of sf.statements) {
    if (ts.isFunctionDeclaration(s) && s.name) funciones.set(s.name.text, s)
    if (ts.isVariableStatement(s)) {
      for (const d of s.declarationList.declarations) {
        if (ts.isIdentifier(d.name) && d.initializer && (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer))) funciones.set(d.name.text, d.initializer)
      }
    }
    if (ts.isFunctionDeclaration(s) && s.modifiers?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword)) exportada = s
    if (ts.isExportAssignment(s) && !s.isExportEquals) {
      if (ts.isIdentifier(s.expression)) nombreExportado = s.expression.text
      else if (ts.isArrowFunction(s.expression) || ts.isFunctionExpression(s.expression)) exportada = s.expression
    }
  }
  if (!exportada && nombreExportado) exportada = funciones.get(nombreExportado) ?? null
  for (const p of exportada?.parameters ?? []) if (p.initializer) salida.push(p.getText(sf))
  return salida
}

describe('LS501 · props de page y layout sin valor por defecto', () => {
  it('el detector distingue el parámetro con default del default de una propiedad', () => {
    expect(parametrosConDefault('export default async function P({ a }: { a?: string } = {}) { return null }')).toHaveLength(1)
    expect(parametrosConDefault('export default function P(props = {}) { return null }')).toHaveLength(1)
    expect(parametrosConDefault('function P({ a }: { a?: string } = {}) { return null }\nexport default P')).toHaveLength(1)
    expect(parametrosConDefault('export default async function P({ a = 1 }: { a?: number }) { return null }')).toEqual([])
    expect(parametrosConDefault('export default function P() { return null }')).toEqual([])
  })

  it('ninguna page.tsx ni layout.tsx de app/ tiene un parámetro por defecto', () => {
    const malas = archivos(join(RAIZ, 'app')).flatMap((ruta) => parametrosConDefault(readFileSync(ruta, 'utf8'), ruta).map((p) => `${ruta.slice(RAIZ.length + 1)}: ${p}`))
    expect(malas).toEqual([])
  })
})
