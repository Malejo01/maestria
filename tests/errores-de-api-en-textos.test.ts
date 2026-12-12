/**
 * LS494 · Los textos de `error:` que llegan a la pantalla viven en `lib/textos.ts` (`ERRORES_API.*` u otra constante de textos), no escritos en la
 * ruta. Con el compilador de TypeScript, en `app/api/**`: ningún `error:` lleva un literal con espacios (tampoco en las ramas de un `a ? 'x' : 'y'`
 * ni de un `a || 'x'`). Pasan los códigos de máquina que lee el cliente (`solo_particular`, `no_disponible`, `limite`…: una palabra o snake_case, sin
 * espacios, en minúsculas) y las constantes. Lo que no se puede mover queda en EXCEPCIONES con su motivo; la lista solo puede achicarse.
 */
import { readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'

const RAIZ = join(__dirname, '..')

function archivos(dir: string, salida: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const r = join(dir, n)
    if (statSync(r).isDirectory()) archivos(r, salida)
    else if (/\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n)) salida.push(r)
  }
  return salida
}

const esCodigoDeMaquina = (t: string) => /^[a-z0-9_]+$/.test(t)

/** «línea: texto» de cada `error:` con un literal que tiene espacios (o una plantilla con espacios). */
export function textosEscritosEnLaRuta(texto: string, nombre = 'x.ts'): { linea: number; texto: string; plantilla: boolean }[] {
  const f = ts.createSourceFile(nombre, texto, ts.ScriptTarget.Latest, true)
  const salida: { linea: number; texto: string; plantilla: boolean }[] = []
  const linea = (n: ts.Node) => f.getLineAndCharacterOfPosition(n.getStart(f)).line + 1
  const hojas = (e: ts.Expression) => {
    if (ts.isParenthesizedExpression(e) || ts.isAsExpression(e)) return hojas(e.expression)
    if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) {
      if (!esCodigoDeMaquina(e.text) && /\s/.test(e.text)) salida.push({ linea: linea(e), texto: e.text, plantilla: false })
    } else if (ts.isTemplateExpression(e)) {
      const fijo = [e.head.text, ...e.templateSpans.map((s) => s.literal.text)].join('')
      if (/\s/.test(fijo)) salida.push({ linea: linea(e), texto: e.getText(f), plantilla: true })
    } else if (ts.isConditionalExpression(e)) {
      hojas(e.whenTrue)
      hojas(e.whenFalse)
    } else if (ts.isBinaryExpression(e) && [ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(e.operatorToken.kind)) {
      hojas(e.left)
      hojas(e.right)
    }
  }
  const visitar = (n: ts.Node) => {
    if (ts.isPropertyAssignment(n) && n.name.getText(f) === 'error') hojas(n.initializer)
    ts.forEachChild(n, visitar)
  }
  visitar(f)
  return salida
}

/** Archivo → cuántas plantillas con texto fijo quedan, con el motivo. Una plantilla lleva un dato adentro; pasarla a función de textos es otro ítem. */
const PLANTILLA = 'Plantilla con un dato adentro (un largo máximo o un número de pregunta): pasarla a una función de textos cambia la forma de ERRORES_API, que los otros chequeos recorren como cadenas. Va en otro ítem'
const EXCEPCIONES: Record<string, { cuantas: number; motivo: string }> = {
  'app/api/teacher/alumnos/[userId]/route.ts': { cuantas: 1, motivo: PLANTILLA },
  'app/api/teacher/classrooms/route.ts': { cuantas: 1, motivo: `${PLANTILLA}. Además dice «aula» (vocabulario: grupo): redacción para Mauro` },
  'app/api/teacher/classrooms/[id]/route.ts': { cuantas: 1, motivo: `${PLANTILLA}. Además dice «aula» (vocabulario: grupo): redacción para Mauro` },
  'app/api/teacher/quizzes/[id]/regenerate-question/route.ts': { cuantas: 1, motivo: `${PLANTILLA}. Además dice «cuestionario» (vocabulario: tarea)` },
}

describe('el detector', () => {
  it('encuentra los literales con espacios, también en condicionales y `||`', () => {
    expect(textosEscritosEnLaRuta("r({ error: 'No encontrado' })")).toHaveLength(1)
    expect(textosEscritosEnLaRuta("r({ error: a ? 'No sirve así' : ERRORES_API.x })")).toHaveLength(1)
    expect(textosEscritosEnLaRuta("r({ error: e.message || 'Algo falló' })")).toHaveLength(1)
    expect(textosEscritosEnLaRuta('r({ error: `Faltan ${n} datos` })')[0].plantilla).toBe(true)
  })
  it('deja pasar los códigos de máquina y las constantes', () => {
    expect(textosEscritosEnLaRuta("r({ error: 'solo_particular' })")).toEqual([])
    expect(textosEscritosEnLaRuta("r({ error: 'limite' })")).toEqual([])
    expect(textosEscritosEnLaRuta('r({ error: ERRORES_API.noEncontrado })')).toEqual([])
    expect(textosEscritosEnLaRuta('r({ error: T.errores.noExiste })')).toEqual([])
    expect(textosEscritosEnLaRuta('r({ error: resultado.error })')).toEqual([])
  })
})

describe('LS494 · los textos de error de la API viven en lib/textos.ts', () => {
  const encontrados: Record<string, { linea: number; texto: string; plantilla: boolean }[]> = {}
  for (const ruta of archivos(join(RAIZ, 'app', 'api'))) {
    const rel = relative(RAIZ, ruta).replace(/\\/g, '/')
    const t = textosEscritosEnLaRuta(leerFuente(ruta), rel)
    if (t.length > 0) encontrados[rel] = t
  }

  it('ninguna ruta devuelve `error:` con un literal con espacios (salvo EXCEPCIONES)', () => {
    const malos = Object.entries(encontrados).flatMap(([rel, ts_]) => {
      const permitidas = EXCEPCIONES[rel]?.cuantas ?? 0
      return ts_.length > permitidas ? ts_.map((t) => `${rel}:${t.linea}: ${t.texto}`) : []
    })
    expect(malos).toEqual([])
  })

  it('las EXCEPCIONES no tienen de más', () => {
    const sobran = Object.entries(EXCEPCIONES).filter(([rel, e]) => (encontrados[rel]?.length ?? 0) < e.cuantas).map(([rel]) => rel)
    expect(sobran).toEqual([])
  })
})
