import { readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'

/**
 * LS276b · Ninguna ruta de la API devuelve un `details` con el mensaje crudo de la excepción: nombres de tablas, hosts, consultas.
 * Eso va al log del servidor (`captureRouteFailure`, `console.error`), no a la respuesta. La persona lee `error`.
 *
 * La guardia mira, en `app/api/**` (no tests) y en `lib/vista-del-grupo-server.ts` (que arma el cuerpo de una ruta), toda propiedad
 * `details` de un objeto literal. La única forma permitida es la de un 400 de validación: `details: <algo>.flatten()` (los mensajes
 * por campo de zod, que son del pedido y no del servidor). Lista de excepciones: solo se achica.
 */
const RAIZ = join(__dirname, '..')
/** `archivo:línea`. Debe quedar vacía; si algún día hace falta una, va acá con su motivo. */
const EXCEPCIONES: string[] = []

function archivos(dir: string): string[] {
  const salida: string[] = []
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const ruta = join(dir, e.name)
    if (e.isDirectory()) salida.push(...archivos(ruta))
    else if (/\.tsx?$/.test(e.name) && !/\.test\./.test(e.name)) salida.push(relative(RAIZ, ruta).replace(/\\/g, '/'))
  }
  return salida
}

/** Dónde hay un `details` que no es un `.flatten()`. Puro, para probarlo. */
export function detailsSospechosos(archivo: string, fuente: string): string[] {
  const sf = ts.createSourceFile(archivo, fuente, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const hallazgos: string[] = []
  const visitar = (n: ts.Node) => {
    const linea = () => `${archivo}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`
    if (ts.isShorthandPropertyAssignment(n) && n.name.text === 'details') hallazgos.push(linea())
    else if (ts.isPropertyAssignment(n) && (ts.isIdentifier(n.name) || ts.isStringLiteral(n.name)) && n.name.text === 'details') {
      const v = n.initializer
      const esFlatten = ts.isCallExpression(v) && ts.isPropertyAccessExpression(v.expression) && v.expression.name.text === 'flatten'
      if (!esFlatten) hallazgos.push(linea())
    }
    ts.forEachChild(n, visitar)
  }
  visitar(sf)
  return hallazgos
}

describe('las rutas no devuelven el mensaje crudo de un error', () => {
  const todos = [...archivos(join(RAIZ, 'app', 'api')), 'lib/vista-del-grupo-server.ts']

  it('hay rutas que mirar (si no, la guardia está ciega)', () => {
    expect(todos.length).toBeGreaterThan(100)
  })

  it('ninguna tiene un `details` que no sea un .flatten() de validación', () => {
    const malos = todos.flatMap((f) => detailsSospechosos(f, leerFuente(f))).filter((h) => !EXCEPCIONES.includes(h))
    expect(malos).toEqual([])
  })

  it('la lista de excepciones no tiene entradas viejas', () => {
    const malos = todos.flatMap((f) => detailsSospechosos(f, leerFuente(f)))
    expect(EXCEPCIONES.filter((e) => !malos.includes(e))).toEqual([])
  })

  it('reconoce los modos en que se devolvía y deja pasar el .flatten()', () => {
    const f = (c: string) => detailsSospechosos('x.ts', c)
    expect(f("const a = { error: 'x', details: error instanceof Error ? error.message : String(error) }")).toHaveLength(1)
    expect(f("const a = { error: 'x', details: 'texto fijo' }")).toHaveLength(1)
    expect(f("const a = { 'details': e.message }")).toHaveLength(1)
    expect(f('const details = 1; const a = { details }')).toHaveLength(1)
    expect(f("const a = { error: 'x', details: parsed.error.flatten() }")).toEqual([])
    expect(f("console.error('Error details:', error)")).toEqual([])
  })
})
