/**
 * LS237 · Los predicados SQL que el código arma como texto, ejecutados en Postgres de verdad.
 *
 *   npx tsx scripts/qa/probar-predicados-sql.ts --env=staging
 *   npx tsx scripts/qa/probar-predicados-sql.ts --env=staging --modulo=lib/zz-copia-de-prueba.ts   (otra copia del módulo)
 *
 * Por qué existe: BO3f pasó los tests de texto (comparaban el SQL como cadena) y falló en la base: sin la clave
 * `corregidaPorDocente`, `jsonb_typeof(...) = 'object' AND ...` da NULL, `NOT NULL` es NULL y el WHERE descarta la fila.
 * Nadie había ejecutado el predicado. Acá cada predicado exportado se evalúa contra una tabla de verdad armada con
 * `WITH a(...) AS (VALUES ...)`, y se compara con lo esperado, escrito aparte en TypeScript.
 *
 * Sólo SELECT (se verifica antes de enviar cada consulta): no escribe nada. Sólo corre con `--env=staging` y pasa por
 * `scripts/lib/db-target.ts`. Sale con código 1 si algún resultado es NULL o distinto de lo esperado. No va al CI: necesita
 * la base de staging.
 *
 * Para sumar otro predicado: exportarlo desde su módulo como texto y agregar una entrada a `PREDICADOS`.
 */
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { resolveDbTarget } from '../lib/db-target'
import { esLectura } from './lib/explain-consultas'

/** Una fila de la tabla de verdad: lo que hay en `answer_payload` (null = columna NULL) y en `is_correct`. */
interface Caso {
  nombre: string
  payload: unknown | null
  isCorrect: boolean | null
}

const VALORACIONES = ['bien', 'parcial', 'mal']

const esObjeto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

/** `MARCA_VALIDA`: la marca de la docente es un objeto con una valoración conocida. Nunca NULL. */
function marcaEsperada(c: Caso): boolean {
  if (!esObjeto(c.payload)) return false
  const marca = c.payload.corregidaPorDocente
  return esObjeto(marca) && typeof marca.valoracion === 'string' && VALORACIONES.includes(marca.valoracion)
}

/** `CONDICION_ESPERA`: no está acertada y no tiene una marca válida. Nunca NULL. */
const esperaEsperada = (c: Caso): boolean => c.isCorrect !== true && !marcaEsperada(c)

const PAYLOADS: [string, unknown | null][] = [
  ['clave ausente (payload vacío)', {}],
  ['clave ausente (otro contenido)', { selectedText: 'x', acceptedAnswers: ['y'] }],
  ['columna answer_payload NULL', null],
  ['objeto válido «bien»', { corregidaPorDocente: { valoracion: 'bien' } }],
  ['objeto válido «parcial»', { corregidaPorDocente: { valoracion: 'parcial', nota: '5' } }],
  ['objeto válido «mal»', { corregidaPorDocente: { valoracion: 'mal' } }],
  ['valoración rara', { corregidaPorDocente: { valoracion: 'regular' } }],
  ['valoración con otra capitalización', { corregidaPorDocente: { valoracion: 'Bien' } }],
  ['valoración que no es texto', { corregidaPorDocente: { valoracion: 1 } }],
  ['objeto sin valoración', { corregidaPorDocente: {} }],
  ['texto en vez de objeto', { corregidaPorDocente: 'bien' }],
  ['null JSON en la clave', { corregidaPorDocente: null }],
  ['lista en vez de objeto', { corregidaPorDocente: [{ valoracion: 'bien' }] }],
  ['número en vez de objeto', { corregidaPorDocente: 3 }],
  ['marca válida y corrección de la IA', { corregidaPorDocente: { valoracion: 'bien' }, correccionIa: { veredicto: 'mal' } }],
]

const CASOS: Caso[] = PAYLOADS.flatMap(([nombre, payload]) =>
  ([null, true, false] as const).map((isCorrect) => ({ nombre: `${nombre} · is_correct ${isCorrect === null ? 'NULL' : isCorrect}`, payload, isCorrect })),
)

interface Predicado {
  /** Nombre exportado por el módulo. */
  exportado: string
  esperado: (c: Caso) => boolean
}

const MODULO_POR_DEFECTO = 'lib/cortas-revisadas-server.ts'

const PREDICADOS: Predicado[] = [
  { exportado: 'MARCA_VALIDA', esperado: marcaEsperada },
  { exportado: 'CONDICION_ESPERA', esperado: esperaEsperada },
]

function argumento(nombre: string): string | null {
  const a = process.argv.find((x) => x.startsWith(`--${nombre}=`))
  return a ? a.slice(nombre.length + 3) : null
}

async function run() {
  if (argumento('env') !== 'staging') {
    console.error('Este script sólo corre con --env=staging (usa la base para evaluar los predicados).')
    process.exit(1)
  }
  const target = await resolveDbTarget({ action: 'probar predicados SQL con SELECT sobre VALUES (no escribe)', destructive: false })
  if (target.environment !== 'staging') {
    console.error(`La base marca "${target.environment}", no "staging": no corre.`)
    process.exit(1)
  }

  const ruta = resolve(argumento('modulo') ?? MODULO_POR_DEFECTO)
  const modulo = (await import(pathToFileURL(ruta).href)) as Record<string, unknown>
  console.log(`Módulo: ${ruta}`)

  const params = CASOS.flatMap((c, i) => [i, c.payload === null ? null : JSON.stringify(c.payload), c.isCorrect])
  const valores = CASOS.map((_, i) => `($${i * 3 + 1}::int, $${i * 3 + 2}::jsonb, $${i * 3 + 3}::boolean)`).join(', ')

  let fallas = 0
  for (const p of PREDICADOS) {
    const texto = modulo[p.exportado]
    if (typeof texto !== 'string') {
      console.error(`✘ ${p.exportado}: el módulo no lo exporta como texto.`)
      fallas++
      continue
    }
    const consulta = `WITH a(id, answer_payload, is_correct) AS (VALUES ${valores}) SELECT id, (${texto}) AS r FROM a ORDER BY id`
    if (!esLectura(consulta)) throw new Error('La consulta de prueba no es una lectura: abortado.')
    const filas = (await target.sql.query(consulta, params)) as { id: number; r: boolean | null }[]

    let malas = 0
    for (const f of filas) {
      const caso = CASOS[f.id]
      const esperado = p.esperado(caso)
      if (f.r !== esperado) {
        malas++
        console.error(`  ✘ ${p.exportado} · ${caso.nombre}: dio ${f.r === null ? 'NULL' : f.r}, se esperaba ${esperado}`)
      }
    }

    // Lo que importa en el WHERE: cada fila cae en el predicado o en su negación, nunca en ninguno de los dos (NULL).
    const complemento = `WITH a(id, answer_payload, is_correct) AS (VALUES ${valores})
      SELECT COUNT(*) FILTER (WHERE (${texto}))::int AS si, COUNT(*) FILTER (WHERE NOT (${texto}))::int AS no, COUNT(*)::int AS total FROM a`
    if (!esLectura(complemento)) throw new Error('La consulta de prueba no es una lectura: abortado.')
    const [c] = (await target.sql.query(complemento, params)) as { si: number; no: number; total: number }[]
    if (c.si + c.no !== c.total) {
      malas++
      console.error(`  ✘ ${p.exportado}: en un WHERE, ${c.total - c.si - c.no} de ${c.total} filas no entran ni en el predicado ni en su negación (da NULL).`)
    }

    if (malas === 0) console.log(`✔ ${p.exportado}: ${filas.length} casos, ninguno NULL, todos como se esperaba (WHERE: ${c.si} sí + ${c.no} no = ${c.total}).`)
    fallas += malas
  }

  if (fallas > 0) {
    console.error(`\n${fallas} resultado(s) mal. Código 1.`)
    process.exit(1)
  }
  console.log('\nTodo OK.')
}

run().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
