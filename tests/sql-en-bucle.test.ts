import { readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import ts from 'typescript'
import { leerFuente, veredictos } from './lib/fuente'

/** Filtro previo: sin la palabra `sql` en el texto no hay consulta que mirar. */
const PISTAS = /sql/i
const yaBien = veredictos('sql-en-bucle', __filename)

/**
 * LS484 · Una consulta `sql` escrita DENTRO de un bucle (for, while, map, forEach, flatMap, reduce, filter, some, every, find) es un N+1 en potencia: las vueltas dependen de los datos.
 * Los casos que quedan están acá con su motivo y su cantidad exacta (la lista solo puede achicarse). Una lectura nueva en bucle se resuelve con
 * `= ANY(${ids})`, `unnest` o un JOIN. Alcance: `app` y `lib`; no ve una consulta escondida en una función que el bucle llama.
 */
export function sqlEnBucle(texto: string, nombre = 'x.ts'): number[] {
  const fuente = ts.createSourceFile(nombre, texto, ts.ScriptTarget.Latest, true, nombre.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const lineas: number[] = []
  const visitar = (n: ts.Node, enBucle: boolean) => {
    let b = enBucle
    if (ts.isForStatement(n) || ts.isForOfStatement(n) || ts.isForInStatement(n) || ts.isWhileStatement(n) || ts.isDoStatement(n)) b = true
    if (ts.isTaggedTemplateExpression(n) && n.tag.getText(fuente) === 'sql' && b) lineas.push(fuente.getLineAndCharacterOfPosition(n.getStart(fuente)).line + 1)
    if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && ['map', 'forEach', 'flatMap', 'reduce', 'filter', 'some', 'every', 'find'].includes(n.expression.name.text)) {
      // Solo la función que se repite es un bucle; lo que se recorre (`(await sql...).map`) se consulta una vez.
      visitar(n.expression.expression, b)
      n.arguments.forEach((c) => visitar(c, true))
      return
    }
    ts.forEachChild(n, (c) => visitar(c, b))
  }
  visitar(fuente, false)
  return lineas
}

const PERMITIDOS: Record<string, { consultas: number; motivo: string }> = {
  'app/api/quiz/save-result/route.ts': { consultas: 1, motivo: 'Escritura: arma los INSERT de las respuestas (uno por pregunta) y los manda juntos en una transacción; no se pueden unificar sin cambiar el orden.' },
  'lib/a-reforzar-alumno-server.ts': { consultas: 1, motivo: 'Escritura: INSERT condicional por cada tema que trae el navegador (tope chico); cada uno depende de lo ya insertado.' },
  'lib/classrooms-server.ts': { consultas: 1, motivo: 'Reintento acotado (8) para un código único: no depende de los datos.' },
  'lib/materia-de-ejemplo-server.ts': { consultas: 6, motivo: 'Escrituras de la materia de ejemplo: unas 8 alumnas ficticias y 2 cuestionarios, una sola vez por docente. Cambiar el orden rompería las claves.' },
  'lib/programas-compartidos-server.ts': { consultas: 1, motivo: 'Reintento acotado (5) cuando el slug ya existía.' },
  'lib/referidos-server.ts': { consultas: 4, motivo: 'Reintento acotado (5) del código, y el premio por cada referido pagado (uno o dos por pago): escrituras condicionales en orden.' },
  'lib/reparto-practica-server.ts': { consultas: 4, motivo: 'Escrituras de un reparto (una por unidad, unos pocos): se arman y se deshacen en orden, con borrado del reparto si falla. Las lecturas ya van en una consulta (LS484).' },
}

function archivos(dir: string, salida: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n.startsWith('.')) continue
    const r = join(dir, n)
    if (statSync(r).isDirectory()) archivos(r, salida)
    else if (/\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n)) salida.push(r)
  }
  return salida
}

describe('LS484 · sql dentro de un bucle', () => {
  it('detecta un sql en un for, en un map y no en uno afuera', () => {
    expect(sqlEnBucle('async function f(a){ for (const x of a) { await sql`SELECT ${x}` } }')).toHaveLength(1)
    expect(sqlEnBucle('const r = await Promise.all(a.map((x) => sql`SELECT ${x}`))')).toHaveLength(1)
    expect(sqlEnBucle('const r = (await sql`SELECT 1`).map((f) => f.id)')).toHaveLength(0)
  })

  it('detecta también filter, some, every y find con un sql adentro', () => {
    for (const metodo of ['filter', 'some', 'every', 'find']) {
      expect(sqlEnBucle(`const r = a.${metodo}(async (x) => (await sql\`SELECT \${x}\`).length > 0)`), metodo).toHaveLength(1)
      expect(sqlEnBucle(`const r = (await sql\`SELECT 1\`).${metodo}((f) => f.id)`), metodo + ' afuera').toHaveLength(0)
    }
  })

  it('cuenta las líneas, no solo cuántos', () => {
    expect(sqlEnBucle('async function f(a){\n  for (const x of a) {\n    await sql`SELECT ${x}`\n  }\n}')).toEqual([3])
  })

  it('solo hay bucles con sql en la lista con motivo (y la lista no tiene de más)', () => {
    const lineas: Record<string, number[]> = {}
    for (const dir of ['app', 'lib']) {
      for (const r of archivos(join(__dirname, '..', dir))) {
        const rel = relative(join(__dirname, '..'), r).replace(/\\/g, '/')
        const firma = yaBien.medir(rel) // antes de leer
        if (yaBien.pasoYa(rel, firma)) continue
        const texto = leerFuente(r)
        const l = PISTAS.test(texto) ? sqlEnBucle(texto, rel) : []
        if (l.length > 0) lineas[rel] = l
        else yaBien.anotar(rel, firma)
      }
    }
    // Cada desvío dice archivo y líneas: un sql en bucle nuevo se encuentra sin buscar.
    const problemas = [...new Set([...Object.keys(lineas), ...Object.keys(PERMITIDOS)])].flatMap((rel) => {
      const hay = lineas[rel]?.length ?? 0
      const permitidas = PERMITIDOS[rel]?.consultas ?? 0
      if (hay === permitidas) return []
      const donde = hay > 0 ? ` (líneas ${lineas[rel].map((l) => `${rel}:${l}`).join(', ')})` : ''
      return [`${rel}: ${hay} sql en bucle, permitidos ${permitidas}${donde}${PERMITIDOS[rel] ? '' : ' · no está en PERMITIDOS: resolvelo con ANY(${ids}), unnest o un JOIN'}`]
    })
    expect(problemas).toEqual([])
  })
})
