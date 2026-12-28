/**
 * L19-b (C401, C405) · Sin red, `signIn('google')` navega a la página de error de Auth.js y la persona queda fuera de la app. En las
 * pantallas de A se entra por `useEntrarConGoogle`, que antes comprueba la conexión: acá no se admite importar ni llamar `signIn`.
 */
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'

const DONDE = ['components/portal', 'components/autodidacta', 'components/alumno/pases-del-instituto.tsx', 'app/(publica)/preparar']
const RAIZ = join(__dirname, '..')

/**
 * Las líneas donde se importa (o reexporta) `signIn` de `next-auth/react`, con o sin alias, o se llama a un `signIn` con lo que sea.
 * Con el parser: un comentario o un texto que lo nombra no cuenta.
 */
export function entradasDirectas(fuente: string): number[] {
  const sf = ts.createSourceFile('a.tsx', fuente, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const lineas = new Set<number>()
  const marcar = (n: ts.Node) => lineas.add(sf.getLineAndCharacterOfPosition(n.getStart()).line + 1)
  const visitar = (n: ts.Node) => {
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier) && n.moduleSpecifier.text === 'next-auth/react') {
      const nombrados = ts.isImportDeclaration(n) ? n.importClause?.namedBindings : n.exportClause
      if (nombrados && (ts.isNamedImports(nombrados) || ts.isNamedExports(nombrados))) {
        for (const e of nombrados.elements) if ((e.propertyName ?? e.name).text === 'signIn') marcar(e)
      }
    }
    if (ts.isCallExpression(n)) {
      const llamado = ts.isPropertyAccessExpression(n.expression) ? n.expression.name : n.expression
      if (ts.isIdentifier(llamado) && llamado.text === 'signIn') marcar(n)
    }
    ts.forEachChild(n, visitar)
  }
  visitar(sf)
  return [...lineas]
}

function archivos(rel: string): string[] {
  if (!statSync(join(RAIZ, rel)).isDirectory()) return [rel]
  return readdirSync(join(RAIZ, rel)).flatMap((nombre) => archivos(`${rel}/${nombre}`))
}

describe('L19-b · nadie entra con Google sin mirar la conexión', () => {
  const fuentes = DONDE.flatMap(archivos).filter((r) => /\.tsx?$/.test(r) && !/\.(test|spec)\./.test(r))

  it('se están leyendo los archivos', () => {
    expect(fuentes).toContain('components/portal/entrar-al-portal.tsx')
    expect(fuentes).toContain('app/(publica)/preparar/entrar-con-google.tsx')
    expect(fuentes).toContain('components/alumno/pases-del-instituto.tsx')
  })

  it.each([
    ['la llamada con google', "void signIn('google', { callbackUrl: '/' })"],
    ['otro proveedor', "signIn('email')"],
    ['el proveedor en una constante', 'signIn(PROVEEDOR, opciones)'],
    ['sin argumentos', 'const x = () => signIn()'],
    ['como propiedad', 'auth.signIn()'],
    ['el import', "import { signIn } from 'next-auth/react'"],
    ['el import con alias', "import { useSession, signIn as entrarYa } from 'next-auth/react'"],
    ['la reexportación', "export { signIn as entrar } from 'next-auth/react'"],
  ])('el detector marca %s', (_, fuente) => {
    expect(entradasDirectas(fuente)).toEqual([1])
  })

  it('el detector deja pasar un comentario, un texto, `useSession` y el hook', () => {
    expect(entradasDirectas("// signIn('google')\nconst t = 'signIn()'\nimport { useSession } from 'next-auth/react'\nconst g = useEntrarConGoogle('/')")).toEqual([])
  })

  it('no hay ninguna entrada directa', () => {
    const halladas = fuentes.flatMap((r) => entradasDirectas(leerFuente(join(RAIZ, r), 'utf8')).map((l) => `${r}:${l}`))
    expect(halladas, 'Usá useEntrarConGoogle(callbackUrl, antes) de hooks/use-entrar-con-google.ts').toEqual([])
  })
})
