/**
 * L22-a (C419, C420) · Cuánto arreglaría un revisor de cortas al armar el banco. Toma las respuestas cortas de la muestra de F8
 * (semilla «f8», 80 preguntas), las pasa por el revisor (`lib/qa/revisor-de-cortas.ts`), juzga la original con el juez de F8 y,
 * si el revisor la completó, juzga también la versión completada, armada en memoria. No retira ni cambia nada.
 *
 *   npx tsx scripts/revisar-cortas-del-banco.ts --estimar                     (staging, sin IA)
 *   npx tsx scripts/revisar-cortas-del-banco.ts --correr --tope-usd=1.5       (staging, con IA)
 *
 * Opciones: --semilla=f8 · --n=80 (la muestra de F8 de la que salen las cortas) · --todas (revisa todas las cortas servibles,
 * sin juez: solo la tasa de retiro y el costo) · --tope-usd (hasta 1,5) · --salida=<carpeta, siempre fuera del repo>
 *
 * - SOLO LEE LA BASE (`soloLectura`) y NO CORRE CONTRA PRODUCCIÓN. Sin --env va a staging: DB_TARGET se ignora.
 * - La IA se llama directo con `generateObject`: no queda fila en `ai_usage_log`.
 * - Sin `--correr` no llama a la IA.
 * - EL TOPE NO SE PASA: antes de cada llamada se suma a lo gastado el PEOR caso de la próxima; si no entra, para. De a una, sin
 *   reintentos, y una llamada que falla sin informar uso se cobra como el peor caso. El tope es por corrida.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { z } from 'zod'
import { estimateCostUsd, usoDelError, type AiSdkUsage } from '../lib/ai-usage'
import { motivoDeNoAptaParaElBanco } from '../lib/programas-compartidos-banco'
import { cabeEnElTope, esquemaDelVeredicto, itemParaElJuez, muestraEstratificada, parsearVeredicto, peorCasoUsd, SISTEMA_DEL_JUEZ_DEL_BANCO, wilson, type Veredicto } from '../lib/qa/muestra-banco'
import {
  accionDeLaRevision,
  aplicarRevision,
  esquemaDeLaRevision,
  leerLaTerceraVia,
  parsearRevision,
  resumirLaTerceraVia,
  SISTEMA_DEL_REVISOR_DE_CORTAS,
  type Accion,
  type Revision,
} from '../lib/qa/revisor-de-cortas'
import { argumentosConEntorno, leerBanco, rutaDeSalida, soloLectura, type Fila } from './medir-banco-del-programa'
import type { Sql } from './lib/db-target'

export const MODELO_DEL_REVISOR = 'claude-sonnet-5-5'
export const MODELO_DEL_JUEZ = 'claude-opus-5'
const ESFUERZO = 'bajo'
const TOPE_MAXIMO = 1.5
const MAX_SALIDA = 3000
/** Supuestos de la estimación (no medidos), los de F8. */
const SALIDA_ESTIMADA = 600
const EXTRA_ENTRADA_ESTIMADA = 700
const EXTRA_ENTRADA_PEOR_CASO = 2000
const ERRORES_SEGUIDOS_PARA_CORTAR = 3

export interface Argumentos {
  correr: boolean
  todas: boolean
  topeUsd: number
  semilla: string
  n: number
  salida: string | null
}

export function leerArgumentos(argv: string[]): Argumentos {
  const valores = new Map<string, string>()
  const banderas = new Set<string>()
  for (const a of argv) {
    if (a === '--correr' || a === '--estimar' || a === '--todas') banderas.add(a)
    else {
      const m = a.match(/^--(n|semilla|tope-usd|salida|env)=(.+)$/)
      if (!m) throw new Error(`No entiendo «${a}».`)
      valores.set(m[1], m[2])
    }
  }
  if (banderas.has('--correr') && banderas.has('--estimar')) throw new Error('--estimar no llama a la IA: no se combina con --correr.')
  const n = valores.has('n') ? Number(valores.get('n')) : 80
  if (!Number.isInteger(n) || n < 1) throw new Error('--n tiene que ser un entero desde 1.')
  const topeUsd = valores.has('tope-usd') ? Number(valores.get('tope-usd')) : TOPE_MAXIMO
  if (!Number.isFinite(topeUsd) || topeUsd <= 0 || topeUsd > TOPE_MAXIMO) throw new Error('--tope-usd tiene que ser mayor que 0 y de hasta 1,5.')
  return { correr: banderas.has('--correr'), todas: banderas.has('--todas'), topeUsd, semilla: valores.get('semilla') ?? 'f8', n, salida: valores.get('salida') ?? null }
}

interface Pedido {
  sistema: string
  prompt: string
  maxSalida: number
}

type Llamada = (pedido: Pedido) => Promise<{ objeto: unknown; usage?: AiSdkUsage }>

export interface Deps {
  sql: Sql
  /** Una llamada al revisor. Lanza si falla. */
  revisar: Llamada
  /** Una llamada al juez de F8. Lanza si falla. */
  juzgar: Llamada
  log(mensaje: string): void
  guardar(ruta: string, contenido: string): void
  produccion: boolean
}

interface Resultado {
  id: number
  programaId: number
  accion: Accion | null
  revision: Revision | null
  veredicto: Veredicto | null
  revisada?: { pregunta: Record<string, unknown>; veredicto: Veredicto | null; motivoDeNoApta: string | null }
  /** Solo en el JSON. */
  pregunta: Record<string, unknown>
}

const usd = (n: number) => `USD ${n.toFixed(4)}`
const pct = (n: number) => `${n.toFixed(1)} %`
const tasa = (x: number, n: number) => {
  if (!n) return `${x}/${n} (sin datos)`
  const [a, b] = wilson(x, n)
  return `${x}/${n} = ${pct((100 * x) / n)} (IC 95 % ${pct(a)} a ${pct(b)})`
}

/** Lo que ven el revisor y el juez. Es el mismo texto que arma F8 (`promptDe`): el test lo compara. */
function promptDe(f: Fila, pregunta: Record<string, unknown> = f.pregunta): string {
  return `Nivel: ${f.nivel} · Carrera: ${f.carrera || '—'} · Materia: ${f.programa_nombre} · Tema: ${f.tema_nombre}\n\n${JSON.stringify(itemParaElJuez(f.tipo, pregunta))}`
}

const NO_EN_PRODUCCION = 'Este script no corre contra producción: la medición de la tercera vía es solo en staging.'

export async function ejecutar(argv: string[], d: Deps) {
  const args = leerArgumentos(argv)
  // Antes de la primera consulta.
  if (d.produccion || argv.includes('--env=production')) throw new Error(NO_EN_PRODUCCION)
  const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const carpeta = rutaDeSalida(args.salida, repo)

  const activas = await leerBanco(soloLectura(d.sql), null)
  const servibles = activas.filter((f) => motivoDeNoAptaParaElBanco(f.pregunta) === null)
  // La muestra de F8 sale de todas las servibles (el sorteo depende de los otros tipos) y después se queda con las cortas.
  const muestra = (args.todas ? [...servibles].sort((a, b) => a.id - b.id) : muestraEstratificada(servibles, { total: args.n }, args.semilla)).filter((f) => f.tipo === 'short_answer')
  if (muestra.length === 0) throw new Error('No hay respuestas cortas servibles para revisar.')

  d.log(`Banco: ${activas.length} activas, ${servibles.length} servibles. ${muestra.length} cortas ${args.todas ? '(todas las servibles, sin juez)' : `de la muestra de F8 (semilla «${args.semilla}», n=${args.n})`}. Revisor ${MODELO_DEL_REVISOR}${args.todas ? '' : `, juez ${MODELO_DEL_JUEZ}`} (esfuerzo ${ESFUERZO}).`)
  d.log(`Ids: ${muestra.map((f) => f.id).join(', ')}`)

  const costoEstimado = (modelo: string, sistema: string, f: Fila) => estimateCostUsd(modelo, Math.ceil((sistema.length + promptDe(f).length) / 3) + EXTRA_ENTRADA_ESTIMADA, SALIDA_ESTIMADA)
  let delRevisor = 0
  let delJuez = 0
  for (const f of muestra) {
    delRevisor += costoEstimado(MODELO_DEL_REVISOR, SISTEMA_DEL_REVISOR_DE_CORTAS, f)
    // Como si todas quedaran completadas: el juez dos veces.
    if (!args.todas) delJuez += 2 * costoEstimado(MODELO_DEL_JUEZ, SISTEMA_DEL_JUEZ_DEL_BANCO, f)
  }
  const estimadoUsd = delRevisor + delJuez
  d.log(`Estimado: ${usd(estimadoUsd)} (revisor ${usd(delRevisor)}, ${usd(delRevisor / muestra.length)} por corta${args.todas ? '' : `; juez ${usd(delJuez)}, contando que todas queden completadas`}). Tope: USD ${args.topeUsd}.`)
  if (estimadoUsd > args.topeUsd) d.log('Aviso: el estimado pasa el tope; se va a cortar antes de terminar.')

  if (!args.correr) {
    d.log('\nEn seco: no llama a la IA ni escribe nada. Para medir: --correr.')
    return { cortas: muestra.length, estimadoUsd, gastadoUsd: 0 }
  }

  const archivo = join(carpeta, `cortas-tercera-via-staging-${new Date().toISOString().replace(/[:.]/g, '-')}.json`)
  const resultados: Resultado[] = []
  const gasto = { revisor: 0, juez: 0 }
  const gastado = () => gasto.revisor + gasto.juez
  // Las que no se llegaron a intentar cuentan como sin revisar y sin juzgar.
  const resumir = () => resumirLaTerceraVia(muestra.map((_, i) => resultados[i] ?? { accion: null, veredicto: null }))
  const guardar = (terminado: boolean) => {
    const resumen = resumir()
    d.guardar(
      archivo,
      JSON.stringify(
        {
          terminado, revisor: MODELO_DEL_REVISOR, juez: args.todas ? null : MODELO_DEL_JUEZ, esfuerzo: ESFUERZO, semilla: args.semilla, n: args.n, todas: args.todas,
          topeUsd: args.topeUsd, gastadoUsd: gastado(), gasto, ids: muestra.map((f) => f.id), resumen, lectura: args.todas ? null : leerLaTerceraVia(resumen), resultados,
        },
        null,
        2,
      ),
    )
  }
  // Se escribe antes de gastar: si la carpeta no sirve, falla acá y no después de pagar.
  guardar(false)

  let erroresSeguidos = 0
  let cortado = false
  /** `null` si no se llamó (tope o fallos seguidos) o si la llamada falló. */
  const llamar = async (quien: 'revisor' | 'juez', id: number, sistema: string, prompt: string): Promise<unknown> => {
    if (cortado) return null
    const modelo = quien === 'revisor' ? MODELO_DEL_REVISOR : MODELO_DEL_JUEZ
    const peor = peorCasoUsd({ modelo, texto: sistema + prompt, maxSalida: MAX_SALIDA, extraEntrada: EXTRA_ENTRADA_PEOR_CASO }, estimateCostUsd)
    if (!cabeEnElTope(gastado(), peor, args.topeUsd)) {
      cortado = true
      d.log(`Corte por el tope: van ${usd(gastado())} y la próxima puede costar hasta ${usd(peor)} (tope USD ${args.topeUsd}).`)
      return null
    }
    const cobrar = (usage: AiSdkUsage | undefined) => {
      gasto[quien] += usage?.inputTokens != null && usage.outputTokens != null ? estimateCostUsd(modelo, usage.inputTokens, usage.outputTokens) : peor
    }
    try {
      const r = await (quien === 'revisor' ? d.revisar : d.juzgar)({ sistema, prompt, maxSalida: MAX_SALIDA })
      cobrar(r.usage)
      erroresSeguidos = 0
      return r.objeto
    } catch (error) {
      cobrar(usoDelError(error))
      // Solo el nombre del error: el mensaje puede traer la pregunta.
      d.log(`  id ${id}: la llamada al ${quien} falló (${error instanceof Error ? error.name : 'error'}).`)
      if (++erroresSeguidos >= ERRORES_SEGUIDOS_PARA_CORTAR) {
        cortado = true
        d.log(`${ERRORES_SEGUIDOS_PARA_CORTAR} llamadas fallidas seguidas: se corta.`)
      }
      return null
    }
  }
  const juzgar = async (f: Fila, pregunta: Record<string, unknown>) => parsearVeredicto(await llamar('juez', f.id, SISTEMA_DEL_JUEZ_DEL_BANCO, promptDe(f, pregunta)))

  for (const f of muestra) {
    if (cortado) break
    const revision = parsearRevision(await llamar('revisor', f.id, SISTEMA_DEL_REVISOR_DE_CORTAS, promptDe(f)))
    // El corte fue antes de revisarla: no se intentó.
    if (cortado && !revision) break
    const accion = revision ? accionDeLaRevision(f.pregunta, revision) : null
    const resultado: Resultado = { id: f.id, programaId: f.programa_id, accion, revision, veredicto: null, pregunta: f.pregunta }
    resultados.push(resultado)
    if (revision && accion === 'completar') {
      const completada = aplicarRevision(f.pregunta, revision)
      resultado.revisada = { pregunta: completada, veredicto: null, motivoDeNoApta: motivoDeNoAptaParaElBanco(completada) }
    }
    if (revision && !args.todas) {
      resultado.veredicto = await juzgar(f, f.pregunta)
      if (resultado.revisada) resultado.revisada.veredicto = await juzgar(f, resultado.revisada.pregunta)
    }
    guardar(false)
  }

  const resumen = resumir()
  const revisadas = resumen.total - resumen.sinRevisar
  d.log(`\nResultado: retiradas ${resumen.retiradas} · completadas ${resumen.completadas} · dejadas ${resumen.dejadas}${resumen.sinRevisar ? ` · sin revisar ${resumen.sinRevisar}` : ''}.`)
  d.log(`  Retiradas: ${tasa(resumen.retiradas, revisadas)}`)
  d.log(`  Completadas que frenan las reglas: ${resumen.completadasFrenadas}`)
  if (!args.todas) {
    d.log(`  Marcadas por el juez en la original: ${resumen.marcadas}; el revisor ataca ${resumen.marcadasAtacadas} (${tasa(resumen.marcadasAtacadas, resumen.marcadas)}).`)
    d.log(`  Sanas retiradas: ${tasa(resumen.sanasRetiradas, resumen.sanas)}`)
    d.log(`  Completadas re-juzgadas: más de una correcta ${tasa(resumen.completadasConMasDeUna, resumen.completadasJuzgadas)} · otro error ${tasa(resumen.completadasConOtroError, resumen.completadasJuzgadas)}`)
    if (resumen.sinJuzgar || resumen.completadasSinJuzgar) d.log(`  Sin juzgar: ${resumen.sinJuzgar} originales y ${resumen.completadasSinJuzgar} completadas.`)
    const l = leerLaTerceraVia(resumen)
    const si = (x: boolean) => (x ? 'sí' : 'no')
    d.log(`C420: ${l.lectura} (ataca 4 de cada 5: ${si(l.ataca)} · retira hasta el 20 % de las sanas: ${si(l.cuidaLasSanas)} · completa bien: ${si(l.completaBien)}). Con n = ${resumen.total}, orienta.`)
  }
  for (const r of resultados.filter((x) => x.accion !== 'dejar')) d.log(`  id ${r.id} · ${r.accion ?? 'sin revisar'}`)
  guardar(true)
  d.log(`\nRevisor: ${revisadas ? usd(gasto.revisor / revisadas) : 'sin datos'} por corta (${usd(gasto.revisor)} en ${revisadas}).`)
  d.log(`Gastado: ${usd(gastado())} de USD ${args.topeUsd} (revisor ${usd(gasto.revisor)}, juez ${usd(gasto.juez)}). Detalle: ${archivo}`)
  return { cortas: muestra.length, estimadoUsd, gastadoUsd: gastado() }
}

// ─── Lo de verdad (base, IA) ─────────────────────────────────────────────────

async function llamadasReales(): Promise<Pick<Deps, 'revisar' | 'juzgar'>> {
  const { cargarClavesDeIA } = await import('./qa/lib/entorno')
  cargarClavesDeIA()
  const { modeloPara } = await import('../lib/modelos-ia')
  const { generateObject } = await import('ai')
  const con = (id: string, schema: typeof esquemaDeLaRevision | typeof esquemaDelVeredicto): Llamada => {
    // Con copia del entorno: el modelo pedido y sin respaldo. Sin clave de Claude lanza acá, antes de la primera llamada.
    const { modelo } = modeloPara('evaluar_calidad', {}, {
      ...process.env,
      MAESTRIA_MODELO_EVALUAR_CALIDAD: `anthropic/${id}`,
      MAESTRIA_ESFUERZO_EVALUAR_CALIDAD: ESFUERZO,
      MAESTRIA_MODELO_RESPALDO: 'ninguno',
    })
    return async ({ sistema, prompt, maxSalida }) => {
      const { object, usage } = await generateObject({
        model: modelo,
        schema: schema as z.ZodType,
        system: sistema,
        prompt,
        maxOutputTokens: maxSalida,
        maxRetries: 0,
        abortSignal: AbortSignal.timeout(120_000),
      })
      return { objeto: object, usage }
    }
  }
  return { revisar: con(MODELO_DEL_REVISOR, esquemaDeLaRevision), juzgar: con(MODELO_DEL_JUEZ, esquemaDelVeredicto) }
}

async function main() {
  const { argv, pedido } = argumentosConEntorno(process.argv.slice(2), process.env)
  // Antes de resolver el destino: ni se conecta.
  if (argv.includes('--env=production')) throw new Error(NO_EN_PRODUCCION)
  // Revisión de L22-a: solo staging (tampoco --env=local, que carga .env.local).
  if (pedido !== 'staging' || argv.some((x) => x.startsWith('--env=') && x !== '--env=staging')) throw new Error(NO_EN_PRODUCCION)
  // db-target lee la bandera de process.argv.
  if (!process.argv.some((a) => a.startsWith('--env='))) process.argv.push(`--env=${pedido}`)
  const args = leerArgumentos(argv)

  const { resolveDbTarget } = await import('./lib/db-target')
  const target = await resolveDbTarget({ action: 'medir el revisor de cortas (solo lectura)', destructive: false })

  const sinIA: Llamada = async () => Promise.reject(new Error('Sin --correr no se llama a la IA.'))
  await ejecutar(argv, {
    sql: target.sql,
    ...(args.correr && !target.isRealProduction ? await llamadasReales() : { revisar: sinIA, juzgar: sinIA }),
    log: (m) => console.log(m),
    guardar: (ruta, contenido) => {
      mkdirSync(dirname(ruta), { recursive: true })
      writeFileSync(ruta, contenido)
    },
    produccion: target.isRealProduction,
  })
}

// Solo corre como script: los tests importan lo de arriba sin disparar nada.
if (/revisar-cortas-del-banco\.ts$/.test((process.argv[1] ?? '').replace(/\\/g, '/')) && !process.env.VITEST) {
  main().catch((e) => {
    console.error(`[ERROR] ${e instanceof Error ? e.message : e}`)
    process.exit(1)
  })
}
