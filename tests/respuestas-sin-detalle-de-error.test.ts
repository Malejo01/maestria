import { readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'

/**
 * LS351 · Ninguna respuesta de la API (4xx o 5xx, JSON o texto) lleva lo que dijo una excepción ni lo que contestó un proveedor:
 * ni `error.message`, `String(error)`, `.stack`, `.cause`, ni los campos de un error de Postgres (`code`, `detail`, `hint`, `table`,
 * `column`, `constraint`...), ni el cuerpo de una respuesta ajena (`await res.text()`, `await res.json()`). Todo eso va a Sentry con
 * `captureRouteFailure`; a la persona le llega el texto amable de la ruta. LS276b ya cerró la propiedad `details`
 * (`tests/rutas-sin-details.test.ts`); ésta mira lo que se mete en los argumentos de cada respuesta.
 *
 * Mira, en `app/api/**\/route.ts` y en los helpers de `lib/` que arman una respuesta, cada `Response.json`, `NextResponse.json`,
 * `new Response` y `new NextResponse`, y marca:
 *  1. cualquier uso de la variable de un `catch (e)` o de un `.catch((e) => ...)` (salvo `e.flatten()` de zod, con los mensajes por campo
 *     del pedido);
 *  2. `.message`, `.stack`, `.cause`, `.detail`, `.hint`, `.table`, `.column`, `.constraint`, `.code`, `.severity`, `.routine`, `.where`;
 *  3. `await <algo>.text()` / `.json()` (el cuerpo de un proveedor).
 * Las excepciones, con su motivo, van en EXCEPCIONES (`archivo|expresión`). Solo se achica.
 */
const RAIZ = join(__dirname, '..')

const EXCEPCIONES: Record<string, string> = {
  'app/api/generate-quiz/route.ts|result.message': 'texto fijo de `insufficient_variety` (lib/quiz-generation): no viene de ninguna excepción',
  'app/api/teacher/diagnosticos/[id]/cuestionarios/route.ts|resultado.message': 'ídem: el mismo `insufficient_variety`',
  'app/api/teacher/grupos/[id]/reparto/[repartoId]/generar/route.ts|resultado.message': 'ídem: el mismo `insufficient_variety`',
}

/** Helpers de lib/ que arman la respuesta de una ruta. */
const HELPERS = [
  'lib/ai-guard.ts', 'lib/borrador-docente-server.ts', 'lib/cuerpo-json.ts', 'lib/ia-no-disponible.ts', 'lib/tope-de-escrituras.ts', 'lib/vista-del-grupo-server.ts',
]

const PROPIEDADES = new Set(['message', 'stack', 'cause', 'detail', 'hint', 'table', 'column', 'constraint', 'code', 'severity', 'routine', 'where'])

function rutas(dir: string): string[] {
  const salida: string[] = []
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const ruta = join(dir, e.name)
    if (e.isDirectory()) salida.push(...rutas(ruta))
    else if (e.name === 'route.ts') salida.push(relative(RAIZ, ruta).replace(/\\/g, '/'))
  }
  return salida
}

const esRespuesta = (n: ts.Node, sf: ts.SourceFile): n is ts.CallExpression | ts.NewExpression =>
  (ts.isCallExpression(n) && /^(NextResponse|Response)\.json$/.test(n.expression.getText(sf))) ||
  (ts.isNewExpression(n) && /^(NextResponse|Response)$/.test(n.expression.getText(sf)))

/** La variable solo decide qué texto fijo se manda (está en la condición de un `a ? b : c`), no viaja en la respuesta. */
function soloDecide(n: ts.Node): boolean {
  for (let hijo = n, p = n.parent; p && !ts.isBlock(p); hijo = p, p = p.parent) {
    if (ts.isConditionalExpression(p)) return p.condition === hijo
  }
  return false
}

/** `archivo|expresión` de cada cosa sospechosa dentro de una respuesta. Puro, para probarlo. */
export function filtraciones(archivo: string, fuente: string): string[] {
  const sf = ts.createSourceFile(archivo, fuente, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const hallazgos: string[] = []
  const marca = (expresion: string) => hallazgos.push(`${archivo}|${expresion}`)

  const mirar = (n: ts.Node, errores: string[]) => {
    if (ts.isIdentifier(n) && errores.includes(n.text)) {
      const p = n.parent
      const esNombre = (ts.isPropertyAssignment(p) && p.name === n) || (ts.isPropertyAccessExpression(p) && p.name === n)
      const esFlatten = ts.isPropertyAccessExpression(p) && p.expression === n && p.name.text === 'flatten'
      if (!esNombre && !esFlatten && !soloDecide(n)) marca(n.text)
    }
    if (ts.isPropertyAccessExpression(n) && PROPIEDADES.has(n.name.text)) marca(n.getText(sf))
    if (ts.isAwaitExpression(n) && ts.isCallExpression(n.expression) && ts.isPropertyAccessExpression(n.expression.expression) && /^(text|json)$/.test(n.expression.expression.name.text)) {
      marca(n.getText(sf))
    }
    ts.forEachChild(n, (c) => mirar(c, errores))
  }

  const visitar = (n: ts.Node, errores: string[]) => {
    let propios = errores
    if (ts.isCatchClause(n) && n.variableDeclaration && ts.isIdentifier(n.variableDeclaration.name)) propios = [...errores, n.variableDeclaration.name.text]
    if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && n.expression.name.text === 'catch') {
      for (const a of n.arguments) {
        if ((ts.isArrowFunction(a) || ts.isFunctionExpression(a)) && a.parameters[0] && ts.isIdentifier(a.parameters[0].name)) propios = [...propios, a.parameters[0].name.text]
      }
    }
    if (esRespuesta(n, sf)) {
      for (const a of n.arguments ?? []) mirar(a, propios)
      return
    }
    ts.forEachChild(n, (c) => visitar(c, propios))
  }
  visitar(sf, [])
  return [...new Set(hallazgos)]
}

describe('LS351 · las respuestas no llevan el detalle de un error', () => {
  const todos = [...rutas(join(RAIZ, 'app', 'api')), ...HELPERS]
  const hallazgos = todos.flatMap((f) => filtraciones(f, leerFuente(f)))

  it('hay rutas que mirar (si no, la guardia está ciega)', () => {
    expect(todos.length).toBeGreaterThan(100)
  })

  it('ninguna respuesta lleva un error, su mensaje ni el cuerpo de un proveedor (salvo las excepciones)', () => {
    expect(hallazgos.filter((h) => !(h in EXCEPCIONES))).toEqual([])
  })

  it('las excepciones siguen haciendo falta', () => {
    expect(Object.keys(EXCEPCIONES).filter((e) => !hallazgos.includes(e))).toEqual([])
  })

  it('autotest: reconoce los modos de filtrar y deja pasar lo legítimo', () => {
    const f = (c: string) => filtraciones('x.ts', c)
    expect(f("try {} catch (error) { return NextResponse.json({ error: error.message }) }")).not.toEqual([])
    expect(f("try {} catch (e) { return NextResponse.json({ error: `fallo ${e}` }) }")).not.toEqual([])
    expect(f("try {} catch (e) { return Response.json({ error: String(e) }) }")).not.toEqual([])
    expect(f("p.catch((err) => NextResponse.json({ error: err }))")).not.toEqual([])
    expect(f("return NextResponse.json({ error: r.stack })")).not.toEqual([])
    expect(f("return NextResponse.json({ error: e.code })")).not.toEqual([])
    expect(f("const r = await fetch(u); return new Response(await r.text())")).not.toEqual([])
    expect(f("const r = await fetch(u); return Response.json({ cuerpo: await r.json() })")).not.toEqual([])
    expect(f("try {} catch (e) { return NextResponse.json({ error: JSON.stringify(e) }) }")).not.toEqual([])
    expect(f("try {} catch (e) { return NextResponse.json({ error: ok ? 'a' : e }) }")).not.toEqual([])
    // Lo legítimo
    expect(f("try {} catch (e) { return Response.json({ error: e instanceof Error ? 'a' : 'b' }) }")).toEqual([])
    expect(f("try {} catch (e) { return NextResponse.json({ error: esFalla(e) || e instanceof Error ? 'a' : 'b' }) }")).toEqual([])
    expect(f("try {} catch (error) { captureRouteFailure(error, {}); return NextResponse.json({ error: 'No se pudo' }, { status: 500 }) }")).toEqual([])
    expect(f("try {} catch (error) { return NextResponse.json({ error: 'x', details: error.flatten() }, { status: 400 }) }")).toEqual([])
    expect(f("try {} catch (error) { console.error(error.message); return NextResponse.json({ error: 'No se pudo', error2: ok }) }")).toEqual([])
    expect(f("return NextResponse.json({ error: { error: 'a' }.error })")).toEqual([])
  })
})
