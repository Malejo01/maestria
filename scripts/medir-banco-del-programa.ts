/**
 * L12.3 (F8) · Cuánto se equivoca el banco del programa (080): toma una muestra al azar, estratificada por tipo, y la juzga el
 * modelo más fuerte del proyecto. Cuenta errores de clave y de consigna, con su intervalo de Wilson al 95 %.
 *
 *   npx tsx scripts/medir-banco-del-programa.ts --estimar                     (staging, sin IA)
 *   npx tsx scripts/medir-banco-del-programa.ts --correr --tope-usd=2         (staging, con IA)
 *   npx tsx scripts/medir-banco-del-programa.ts --env=production --correr --tope-usd=2
 *
 * Opciones: --n=80 (total, repartido por igual entre los tipos) o --n-por-tipo=20 · --programa=<id o slug> ·
 * --semilla=<texto> · --modelo=claude-opus-5 · --esfuerzo=bajo|medio · --salida=<carpeta, nunca dentro de docs/>
 *
 * - SOLO LEE LA BASE, en cualquier entorno: el cliente pasa por `soloLectura`, que rechaza todo lo que no empiece con SELECT.
 *   El juez se llama directo con `generateObject`, sin las funciones que anotan el uso, así que tampoco queda fila en
 *   `ai_usage_log`: el gasto se ve en la consola, en el JSON y en el panel del proveedor.
 * - Sin `--correr` no llama a la IA.
 * - EL TOPE NO SE PASA: antes de cada llamada se suma a lo gastado el PEOR caso de la próxima (un token por byte de entrada y
 *   la salida máxima entera); si no entra, para. Va de a una, sin reintentos, y una llamada que falla sin informar uso se cobra
 *   como el peor caso. Contra producción el tope no puede ser mayor que USD 2.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { estimateCostUsd, usoDelError, type AiSdkUsage } from '../lib/ai-usage'
import { aptaParaElBanco } from '../lib/programas-compartidos-banco'
import {
  agregarPorTipo,
  cabeEnElTope,
  esquemaDelVeredicto,
  itemParaElJuez,
  muestraEstratificada,
  parsearVeredicto,
  peorCasoUsd,
  SISTEMA_DEL_JUEZ_DEL_BANCO,
  tasaPonderada,
  TIPOS_DE_LA_MUESTRA,
  wilson,
  type Cuantas,
  type Veredicto,
} from '../lib/qa/muestra-banco'
import type { Sql } from './lib/db-target'

export const MODELO_POR_DEFECTO = 'claude-opus-5'
const MODELOS = ['claude-opus-5', 'claude-sonnet-5-5', 'claude-haiku-5-5']
const TOPE_POR_DEFECTO = 2
const TOPE_EN_PRODUCCION = 2
/** Salida máxima de una llamada (incluye el pensamiento). Con ella se calcula el peor caso. */
const MAX_SALIDA = 3000
/** Supuestos de la estimación (no medidos): salida por pregunta y lo que suma el esquema a la entrada. */
const SALIDA_ESTIMADA = 600
const EXTRA_ENTRADA_ESTIMADA = 700
const EXTRA_ENTRADA_PEOR_CASO = 2000
const ERRORES_SEGUIDOS_PARA_CORTAR = 3

export interface Argumentos {
  correr: boolean
  topeUsd: number
  cuantas: Cuantas
  programa: string | null
  semilla: string
  modelo: string
  esfuerzo: 'bajo' | 'medio'
  salida: string | null
}

export function leerArgumentos(argv: string[]): Argumentos {
  const valores = new Map<string, string>()
  let correr = false
  let estimar = false
  for (const a of argv) {
    if (a === '--correr') correr = true
    else if (a === '--estimar') estimar = true
    else {
      const m = a.match(/^--(n|n-por-tipo|programa|semilla|modelo|esfuerzo|tope-usd|salida|env)=(.+)$/)
      if (!m) throw new Error(`No entiendo «${a}».`)
      valores.set(m[1], m[2])
    }
  }
  if (correr && estimar) throw new Error('--estimar no llama a la IA: no se combina con --correr.')
  const entero = (nombre: string) => {
    const n = Number(valores.get(nombre))
    if (!Number.isInteger(n) || n < 1) throw new Error(`--${nombre} tiene que ser un entero desde 1.`)
    return n
  }
  if (valores.has('n') && valores.has('n-por-tipo')) throw new Error('Usá --n o --n-por-tipo, no los dos.')
  const cuantas: Cuantas = valores.has('n-por-tipo') ? { porTipo: entero('n-por-tipo') } : { total: valores.has('n') ? entero('n') : 80 }
  const topeUsd = valores.has('tope-usd') ? Number(valores.get('tope-usd')) : TOPE_POR_DEFECTO
  if (!Number.isFinite(topeUsd) || topeUsd <= 0) throw new Error('--tope-usd tiene que ser un número mayor que 0.')
  const modelo = (valores.get('modelo') ?? MODELO_POR_DEFECTO).replace(/^anthropic\//, '')
  if (!MODELOS.includes(modelo)) throw new Error(`--modelo tiene que ser uno de: ${MODELOS.join(', ')}.`)
  const esfuerzo = valores.get('esfuerzo') ?? 'bajo'
  if (esfuerzo !== 'bajo' && esfuerzo !== 'medio') throw new Error('--esfuerzo es bajo o medio.')
  return { correr, topeUsd, cuantas, programa: valores.get('programa') ?? null, semilla: valores.get('semilla') ?? 'f8', modelo, esfuerzo, salida: valores.get('salida') ?? null }
}

export function rutaDeSalida(pedida: string | null, repo: string): string {
  const carpeta = resolve(pedida ?? join(tmpdir(), 'maestria-muestra-banco'))
  const desdeDocs = relative(resolve(repo, 'docs').toLowerCase(), carpeta.toLowerCase())
  if (!desdeDocs.startsWith('..') && !isAbsolute(desdeDocs)) throw new Error('--salida no puede estar dentro de docs/ (el repo es público).')
  return carpeta
}

/** El cliente de la base que solo deja leer: cualquier sentencia que no empiece con SELECT tira antes de salir. */
export function soloLectura(sql: Sql): Sql {
  return ((partes: TemplateStringsArray, ...valores: unknown[]) => {
    if (!/^\s*SELECT\b/i.test(partes.join('?'))) throw new Error('Este script solo lee: la sentencia no es un SELECT.')
    return (sql as unknown as (p: TemplateStringsArray, ...v: unknown[]) => unknown)(partes, ...valores)
  }) as unknown as Sql
}

export interface Deps {
  sql: Sql
  /** Una llamada al juez. Lanza si falla. */
  juzgar(pedido: { sistema: string; prompt: string; maxSalida: number }): Promise<{ objeto: unknown; usage?: AiSdkUsage }>
  log(mensaje: string): void
  guardar(ruta: string, contenido: string): void
  produccion: boolean
}

interface Fila {
  id: number
  programa_id: number
  programa_slug?: string | null
  programa_nombre: string
  carrera: string
  nivel: string
  tema_nombre: string
  tipo: string
  pregunta: Record<string, unknown>
}

interface Resultado {
  id: number
  programaId: number
  tipo: string
  veredicto: Veredicto | null
  /** Solo de las que fallaron, y solo en el JSON. */
  pregunta?: Record<string, unknown>
}

const usd = (n: number) => `USD ${n.toFixed(4)}`
const pct = (n: number) => `${n.toFixed(1)} %`

function promptDe(f: Fila): string {
  return `Nivel: ${f.nivel} · Carrera: ${f.carrera || '—'} · Materia: ${f.programa_nombre} · Tema: ${f.tema_nombre}\n\n${JSON.stringify(itemParaElJuez(f.tipo, f.pregunta))}`
}

async function leerBanco(sql: Sql, programa: string | null): Promise<Fila[]> {
  const filas = (await sql`
    SELECT b.id, b.programa_id, p.slug AS programa_slug, p.nombre AS programa_nombre, p.carrera, p.nivel, b.tema_nombre, b.tipo, b.pregunta
    FROM banco_programa_preguntas b
    JOIN programas_compartidos p ON p.id = b.programa_id
    WHERE b.estado = 'activa'
    ORDER BY b.id
  `) as Fila[]
  const elegidas = programa === null ? filas : filas.filter((f) => String(f.programa_id) === programa || f.programa_slug === programa)
  return elegidas.map((f) => ({ ...f, id: Number(f.id), programa_id: Number(f.programa_id) }))
}

export async function ejecutar(argv: string[], d: Deps) {
  const args = leerArgumentos(argv)
  if (d.produccion && args.topeUsd > TOPE_EN_PRODUCCION) throw new Error(`Contra producción el tope es de hasta USD ${TOPE_EN_PRODUCCION}.`)
  const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const carpeta = rutaDeSalida(args.salida, repo)

  const activas = await leerBanco(soloLectura(d.sql), args.programa)
  // Solo lo que de verdad se le puede servir a un alumno (el mismo filtro que aplica la práctica al leer el banco).
  const banco = activas.filter((f) => aptaParaElBanco(f.pregunta))
  if (banco.length === 0) throw new Error('No hay preguntas activas y aptas en el banco para medir.')
  const enElBanco: Record<string, number> = {}
  for (const f of banco) enElBanco[f.tipo] = (enElBanco[f.tipo] ?? 0) + 1
  const muestra = muestraEstratificada(banco, args.cuantas, args.semilla)

  d.log(`Banco: ${activas.length} activas, ${banco.length} aptas. Semilla «${args.semilla}», juez ${args.modelo} (esfuerzo ${args.esfuerzo}).`)
  d.log('Por tipo (en la muestra / en el banco):')
  for (const t of TIPOS_DE_LA_MUESTRA) d.log(`  ${t}: ${muestra.filter((f) => f.tipo === t).length} / ${enElBanco[t] ?? 0}`)
  const otros = banco.filter((f) => !(TIPOS_DE_LA_MUESTRA as readonly string[]).includes(f.tipo)).length
  if (otros) d.log(`  otros tipos, fuera de la muestra: ${otros}`)
  d.log('Por programa (en la muestra):')
  for (const id of [...new Set(muestra.map((f) => f.programa_id))].sort((a, b) => a - b)) {
    const suyas = muestra.filter((f) => f.programa_id === id)
    d.log(`  ${suyas[0].programa_nombre} (id ${id}): ${suyas.length}`)
  }
  let entradaEstimada = 0
  for (const f of muestra) entradaEstimada += Math.ceil((SISTEMA_DEL_JUEZ_DEL_BANCO.length + promptDe(f).length) / 3) + EXTRA_ENTRADA_ESTIMADA
  const estimadoUsd = estimateCostUsd(args.modelo, entradaEstimada, muestra.length * SALIDA_ESTIMADA)
  d.log(`Estimado: ${usd(estimadoUsd)} por ${muestra.length} preguntas (${entradaEstimada} tokens de entrada y ${muestra.length * SALIDA_ESTIMADA} de salida, supuestos). Tope: USD ${args.topeUsd}.`)
  if (estimadoUsd > args.topeUsd) d.log('Aviso: el estimado pasa el tope; se va a cortar antes de terminar la muestra.')

  const resultados: Resultado[] = []
  let gastadoUsd = 0
  if (!args.correr) {
    d.log('\nEn seco: no llama a la IA ni escribe nada. Para medir: --correr.')
    return { estimadoUsd, gastadoUsd, juzgadas: 0 }
  }

  const archivo = join(carpeta, `muestra-banco-${d.produccion ? 'produccion' : 'staging'}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`)
  const guardar = (terminado: boolean) =>
    d.guardar(
      archivo,
      JSON.stringify({ terminado, modelo: args.modelo, esfuerzo: args.esfuerzo, semilla: args.semilla, programa: args.programa, topeUsd: args.topeUsd, gastadoUsd, enElBanco, muestra: muestra.map((f) => f.id), resumen: agregarPorTipo(resultados), resultados }, null, 2),
    )
  // Se escribe antes de gastar: si la carpeta no sirve, falla acá y no después de pagar.
  guardar(false)

  let erroresSeguidos = 0
  for (const f of muestra) {
    const prompt = promptDe(f)
    const peor = peorCasoUsd({ modelo: args.modelo, texto: SISTEMA_DEL_JUEZ_DEL_BANCO + prompt, maxSalida: MAX_SALIDA, extraEntrada: EXTRA_ENTRADA_PEOR_CASO }, estimateCostUsd)
    if (!cabeEnElTope(gastadoUsd, peor, args.topeUsd)) {
      d.log(`Corte por el tope: van ${usd(gastadoUsd)} y la próxima puede costar hasta ${usd(peor)} (tope USD ${args.topeUsd}).`)
      break
    }
    const cobrar = (usage: AiSdkUsage | undefined) => {
      gastadoUsd += usage?.inputTokens != null && usage.outputTokens != null ? estimateCostUsd(args.modelo, usage.inputTokens, usage.outputTokens) : peor
    }
    const resultado: Resultado = { id: f.id, programaId: f.programa_id, tipo: f.tipo, veredicto: null }
    try {
      const r = await d.juzgar({ sistema: SISTEMA_DEL_JUEZ_DEL_BANCO, prompt, maxSalida: MAX_SALIDA })
      cobrar(r.usage)
      resultado.veredicto = parsearVeredicto(r.objeto)
      erroresSeguidos = 0
    } catch (error) {
      cobrar(usoDelError(error))
      erroresSeguidos++
      // Solo el nombre del error: el mensaje puede traer la pregunta.
      d.log(`  id ${f.id}: la llamada falló (${error instanceof Error ? error.name : 'error'}).`)
    }
    const v = resultado.veredicto
    if (v && (v.errorDeClave || v.errorDeConsigna)) resultado.pregunta = f.pregunta
    resultados.push(resultado)
    guardar(false)
    if (erroresSeguidos >= ERRORES_SEGUIDOS_PARA_CORTAR) {
      d.log(`${ERRORES_SEGUIDOS_PARA_CORTAR} llamadas fallidas seguidas: se corta.`)
      break
    }
  }

  const resumen = agregarPorTipo(resultados)
  const juzgadas = resumen[resumen.length - 1].n
  const tasa = (x: number, n: number) => {
    const [a, b] = wilson(x, n)
    return n ? `${x}/${n} = ${pct((100 * x) / n)} (IC 95 % ${pct(a)} a ${pct(b)})` : 'sin datos'
  }
  d.log('\nResultado:')
  for (const r of resumen) d.log(`  ${r.tipo}: ${r.n} juzgadas${r.sinJuzgar ? ` (${r.sinJuzgar} sin juzgar)` : ''} · clave ${tasa(r.clave, r.n)} · consigna ${tasa(r.consigna, r.n)}`)
  for (const cual of ['clave', 'consigna'] as const) {
    const t = tasaPonderada(resumen, enElBanco, cual)
    if (t !== null) d.log(`  Ponderado por la composición del banco, error de ${cual}: ${pct(t)}`)
  }
  const fallaron = resultados.filter((r) => r.pregunta)
  d.log(`\nFallaron ${fallaron.length}:`)
  for (const r of fallaron) {
    const v = r.veredicto as Veredicto
    const que = [v.errorDeClave ? 'clave' : null, v.errorDeConsigna ? 'consigna' : null].filter(Boolean).join(' y ')
    d.log(`  id ${r.id} · ${r.tipo} · ${que} · ${v.motivo.slice(0, 140)}`)
  }
  guardar(true)
  d.log(`\nGastado: ${usd(gastadoUsd)} de USD ${args.topeUsd}. Detalle: ${archivo}`)
  return { estimadoUsd, gastadoUsd, juzgadas }
}

// ─── Lo de verdad (base, IA) ─────────────────────────────────────────────────

async function juezReal(args: Argumentos): Promise<Deps['juzgar']> {
  const { cargarClavesDeIA } = await import('./qa/lib/entorno')
  cargarClavesDeIA()
  const { modeloPara } = await import('../lib/modelos-ia')
  const { generateObject } = await import('ai')
  // Con copia del entorno: el juez es el modelo pedido, sin respaldo (otro modelo no puede juzgar sin que se sepa).
  const env = {
    ...process.env,
    MAESTRIA_MODELO_EVALUAR_CALIDAD: `anthropic/${args.modelo}`,
    MAESTRIA_ESFUERZO_EVALUAR_CALIDAD: args.esfuerzo,
    MAESTRIA_MODELO_RESPALDO: 'ninguno',
  }
  // Sin clave de Claude lanza acá, antes de la primera llamada.
  const { modelo } = modeloPara('evaluar_calidad', {}, env)
  return async ({ sistema, prompt, maxSalida }) => {
    const { object, usage } = await generateObject({
      model: modelo,
      schema: esquemaDelVeredicto,
      system: sistema,
      prompt,
      maxOutputTokens: maxSalida,
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(120_000),
    })
    return { objeto: object, usage }
  }
}

async function main() {
  // Staging por defecto: sin `--env` ni DB_TARGET, se pide staging.
  if (!process.argv.some((a) => a.startsWith('--env=')) && !process.env.DB_TARGET) process.argv.push('--env=staging')
  const argv = process.argv.slice(2)
  const args = leerArgumentos(argv)
  const pedido = argv.find((a) => a.startsWith('--env='))?.slice('--env='.length) ?? process.env.DB_TARGET

  const { resolveDbTarget } = await import('./lib/db-target')
  // Solo lee: sin la confirmación de escritura de producción.
  const target = await resolveDbTarget({ action: 'medir el banco del programa (solo lectura)', destructive: false })
  if (target.isRealProduction && pedido !== 'production' && pedido !== 'local') {
    throw new Error(`Se pidió «${pedido}» pero el destino es PRODUCCIÓN. Para medir producción: --env=production.`)
  }

  await ejecutar(argv, {
    sql: target.sql,
    juzgar: args.correr ? await juezReal(args) : async () => Promise.reject(new Error('Sin --correr no se llama a la IA.')),
    log: (m) => console.log(m),
    guardar: (ruta, contenido) => {
      mkdirSync(dirname(ruta), { recursive: true })
      writeFileSync(ruta, contenido)
    },
    produccion: target.isRealProduction,
  })
}

// Solo corre como script: los tests importan lo de arriba sin disparar nada.
if (/medir-banco-del-programa\.ts$/.test((process.argv[1] ?? '').replace(/\\/g, '/')) && !process.env.VITEST) {
  main().catch((e) => {
    console.error(`[ERROR] ${e instanceof Error ? e.message : e}`)
    process.exit(1)
  })
}
