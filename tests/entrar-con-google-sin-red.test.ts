/**
 * L19-b (C401) · Sin red, `signIn('google')` navega a la página de error de Auth.js y la persona queda fuera de la app. En las
 * pantallas de A se entra por `useEntrarConGoogle`, que antes comprueba la conexión: acá no se admite la llamada directa.
 */
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'

const DONDE = ['components/portal', 'components/autodidacta', 'components/alumno/pases-del-instituto.tsx', 'app/(publica)/preparar']
const RAIZ = join(__dirname, '..')

/** Las líneas con `signIn('google', …)`. Con el parser: un comentario que lo nombra no cuenta. */
export function llamadasDirectas(fuente: string): number[] {
  const sf = ts.createSourceFile('a.tsx', fuente, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const lineas: number[] = []
  const visitar = (n: ts.Node) => {
    if (ts.isCallExpression(n) && n.expression.getText() === 'signIn') {
      const primero = n.arguments[0]
      if (primero && ts.isStringLiteralLike(primero) && primero.text === 'google') lineas.push(sf.getLineAndCharacterOfPosition(n.getStart()).line + 1)
    }
    ts.forEachChild(n, visitar)
  }
  visitar(sf)
  return lineas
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

  it('el detector marca la llamada directa y no un comentario', () => {
    expect(llamadasDirectas("void signIn('google', { callbackUrl: '/' })")).toEqual([1])
    expect(llamadasDirectas('const x = () => signIn(`google`)')).toEqual([1])
    expect(llamadasDirectas("// signIn('google')\nsignIn(PROVEEDOR)")).toEqual([])
  })

  it('no hay ninguna llamada directa', () => {
    const halladas = fuentes.flatMap((r) => llamadasDirectas(leerFuente(join(RAIZ, r), 'utf8')).map((l) => `${r}:${l}`))
    expect(halladas, 'Usá useEntrarConGoogle(callbackUrl, antes) de hooks/use-entrar-con-google.ts').toEqual([])
  })
})
