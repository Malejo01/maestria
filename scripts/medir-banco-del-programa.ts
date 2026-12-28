/**
 * L12.3 (F8) · Cuánto se equivoca el banco del programa (080): toma una muestra al azar, estratificada por tipo, y la juzga el
 * modelo más fuerte del proyecto. Cuenta errores de clave y de consigna, con su intervalo de Wilson al 95 %, y dice cómo se
 * lee (`lecturaDeLaMuestra`). No retira ni cambia nada.
 *
 *   npx tsx scripts/medir-banco-del-programa.ts --estimar                     (staging, sin IA)
 *   npx tsx scripts/medir-banco-del-programa.ts --correr --tope-usd=2         (staging, con IA)
 *   npx tsx scripts/medir-banco-del-programa.ts --env=production --correr --tope-usd=2
 *
 * C468 · Para volver a medir después de un cambio (pasos en `docs/calidad/f8-volver-a-medir.md`):
 *   --creadas-desde=AAAA-MM-DD   mide solo lo armado desde ese día (hora de Argentina), ese día incluido
 *   --comparar=<json anterior>   pone al lado las tasas de esa corrida, con sus intervalos
 *
 * Opciones: --n=80 (total, repartido por igual entre los tipos) o --n-por-tipo=20 · --programa=<id o slug> ·
 * --marcadas=10 (aparte de --n: las que frenan las reglas de clave, solo para el cruce; de 0 a 20; se juzgan al final) ·
 * --semilla=<texto> · --modelo=claude-opus-5 · --esfuerzo=bajo|medio · --salida=<carpeta, siempre fuera del repo>
 *
 * Sin --env va a staging: DB_TARGET se ignora.
 *
 * - SOLO LEE LA BASE, en cualquier entorno: el cliente pasa por `soloLectura`, que rechaza todo lo que no empiece con SELECT y
 *   corre cada consulta en una transacción de solo lectura.
 *   El juez se llama directo con `generateObject`, sin las funciones que anotan el uso, así que tampoco queda fila en
 *   `ai_usage_log`: el gasto se ve en la consola, en el JSON y en el panel del proveedor.
 * - Sin `--correr` no llama a la IA.
 * - EL TOPE NO SE PASA: antes de cada llamada se suma a lo gastado el PEOR caso de la próxima (un token por byte de entrada y
 *   la salida máxima entera); si no entra, para. Va de a una, sin reintentos, y una llamada que falla sin informar uso se cobra
 *   como el peor caso. Contra producción el tope no puede ser mayor que USD 2.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { estimateCostUsd, usoDelError, type AiSdkUsage } from '../lib/ai-usage'
import { avisosDeClave } from '../lib/avisos-de-clave'
import { diaIsoAR } from '../lib/fecha-ar'
import { motivoDeNoAptaParaElBanco } from '../lib/programas-compartidos-banco'
import {
  agregarPorTipo,
  cabeEnElTope,
  esquemaDelVeredicto,
  itemParaElJuez,
  lecturaDeLaMuestra,
  META_DE_CLAVE,
  META_DE_CONSIGNA,
  muestraEstratificada,
  parsearVeredicto,
  repartirPorTipo,
  peorCasoUsd,
  SISTEMA_DEL_JUEZ_DEL_BANCO,
  soloAceptadasIncompletas,
  tasaPonderada,
  TIPOS_DE_LA_MUESTRA,
  wilson,
  type Cuantas,
  type ResumenDeTipo,
  type Veredicto,
} from '../lib/qa/muestra-banco'
import type { Sql } from './lib/db-target'

export const MODELO_POR_DEFECTO = 'claude-opus-5'
const MODELOS = ['claude-opus-5', 'claude-sonnet-5-5', 'claude-haiku-5-5']
const TOPE_POR_DEFECTO = 2
const MARCADAS_POR_DEFECTO = 10
const MARCADAS_COMO_MAXIMO = 20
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
  marcadas: number
  programa: string | null
  semilla: string
  modelo: string
  esfuerzo: 'bajo' | 'medio'
  salida: string | null
  /** AAAA-MM-DD. */
  creadasDesde: string | null
  /** Ruta del JSON de una corrida anterior. */
  comparar: string | null
}

export function leerArgumentos(argv: string[]): Argumentos {
  const valores = new Map<string, string>()
  let correr = false
  let estimar = false
  for (const a of argv) {
    if (a === '--correr') correr = true
    else if (a === '--estimar') estimar = true
    else {
      const m = a.match(/^--(n|n-por-tipo|marcadas|programa|semilla|modelo|esfuerzo|tope-usd|salida|creadas-desde|comparar|env)=(.+)$/)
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
  const marcadas = valores.has('marcadas') ? Number(valores.get('marcadas')) : MARCADAS_POR_DEFECTO
  if (!Number.isInteger(marcadas) || marcadas < 0 || marcadas > MARCADAS_COMO_MAXIMO) throw new Error(`--marcadas tiene que ser un entero de 0 a ${MARCADAS_COMO_MAXIMO}.`)
  const topeUsd = valores.has('tope-usd') ? Number(valores.get('tope-usd')) : TOPE_POR_DEFECTO
  if (!Number.isFinite(topeUsd) || topeUsd <= 0) throw new Error('--tope-usd tiene que ser un número mayor que 0.')
  const modelo = (valores.get('modelo') ?? MODELO_POR_DEFECTO).replace(/^anthropic\//, '')
  if (!MODELOS.includes(modelo)) throw new Error(`--modelo tiene que ser uno de: ${MODELOS.join(', ')}.`)
  const esfuerzo = valores.get('esfuerzo') ?? 'bajo'
  if (esfuerzo !== 'bajo' && esfuerzo !== 'medio') throw new Error('--esfuerzo es bajo o medio.')
  const creadasDesde = valores.get('creadas-desde') ?? null
  if (creadasDesde !== null && !esUnDia(creadasDesde)) throw new Error('--creadas-desde es una fecha AAAA-MM-DD.')
  return { creadasDesde, comparar: valores.get('comparar') ?? null, correr, topeUsd, cuantas, marcadas, programa: valores.get('programa') ?? null, semilla: valores.get('semilla') ?? 'f8', modelo, esfuerzo, salida: valores.get('salida') ?? null }
}

function esUnDia(texto: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false
  const f = new Date(`${texto}T12:00:00Z`)
  // El 30 de febrero no falla solo: se corre a marzo.
  return !Number.isNaN(f.getTime()) && f.toISOString().slice(0, 10) === texto
}

/** C468 · Las armadas desde ese día de Argentina, incluido. Sin fecha, todas; con fecha, la que no dice cuándo se armó queda afuera. */
export function filtrarCreadasDesde<T extends { creada_el?: string | Date | null }>(filas: T[], desde: string | null): T[] {
  if (desde === null) return filas
  return filas.filter((f) => f.creada_el != null && diaIsoAR(new Date(f.creada_el)) >= desde)
}

/** C468 · Qué no llega a lo pedido (con `total`, cada tipo debería aportar una parte igual). Vacío si alcanza. */
export function avisosDeMuestraCorta(disponibles: Record<string, number>, cuantas: Cuantas): string[] {
  const reparto = repartirPorTipo(disponibles, cuantas)
  const porTipo = 'porTipo' in cuantas ? cuantas.porTipo : Math.floor(cuantas.total / TIPOS_DE_LA_MUESTRA.length)
  const avisos: string[] = []
  const hay = TIPOS_DE_LA_MUESTRA.reduce((suma, t) => suma + reparto[t], 0)
  if ('total' in cuantas && hay < cuantas.total) avisos.push(`Aviso: se pidieron ${cuantas.total} y hay ${hay} servibles: se mide con las que hay.`)
  const cortos = TIPOS_DE_LA_MUESTRA.filter((t) => (disponibles[t] ?? 0) < porTipo)
  if (cortos.length) avisos.push(`Aviso: no llegan a lo pedido por tipo: ${cortos.map((t) => `${t} ${disponibles[t] ?? 0} de ${porTipo}`).join(', ')}.`)
  return avisos
}

export interface CorridaAnterior {
  resumen: ResumenDeTipo[]
  /** Las servibles del banco por tipo, para ponderar. */
  enElBanco: Record<string, number>
  terminado?: boolean
  modelo?: string
  esfuerzo?: string
}

const esCuenta = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0
const esObjeto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

/** C468 · Lo que se usa del JSON de otra corrida. Los errores no citan el archivo: trae preguntas. */
export function leerCorridaAnterior(texto: string): CorridaAnterior {
  const mal = (que: string) => new Error(`--comparar: el archivo no es el JSON de una corrida de este script (${que}).`)
  let json: unknown
  try {
    json = JSON.parse(texto)
  } catch {
    throw mal('no es JSON')
  }
  if (!esObjeto(json) || !Array.isArray(json.resumen)) throw mal('falta «resumen»')
  const resumen = json.resumen.map((r: unknown): ResumenDeTipo => {
    if (!esObjeto(r) || typeof r.tipo !== 'string' || !esCuenta(r.n) || !esCuenta(r.clave) || !esCuenta(r.consigna) || r.clave > r.n || r.consigna > r.n) {
      throw mal('una fila de «resumen» no tiene tipo, n, clave y consigna coherentes')
    }
    return { tipo: r.tipo, n: r.n, clave: r.clave, consigna: r.consigna, sinJuzgar: esCuenta(r.sinJuzgar) ? r.sinJuzgar : 0, aceptadasIncompletas: esCuenta(r.aceptadasIncompletas) ? r.aceptadasIncompletas : 0 }
  })
  if (!resumen.some((r) => r.tipo === 'total')) throw mal('«resumen» no tiene la fila «total»')
  const servibles = esObjeto(json.enElBanco) ? json.enElBanco.servibles : undefined
  if (!esObjeto(servibles) || !Object.values(servibles).every(esCuenta)) throw mal('falta «enElBanco.servibles»')
  return {
    resumen,
    enElBanco: servibles as Record<string, number>,
    terminado: typeof json.terminado === 'boolean' ? json.terminado : undefined,
    modelo: typeof json.modelo === 'string' ? json.modelo : undefined,
    esfuerzo: typeof json.esfuerzo === 'string' ? json.esfuerzo : undefined,
  }
}

export interface FilaComparada {
  tipo: string
  cual: 'clave' | 'consigna'
  antes: { errores: number; n: number; ic: [number, number] }
  ahora: { errores: number; n: number; ic: [number, number] }
  /** «bajó» y «subió» solo si los intervalos de Wilson no se tocan. */
  intervalos: 'bajó' | 'subió' | 'se pisan' | 'sin datos'
}

export interface Comparacion {
  filas: FilaComparada[]
  ponderado: Record<'clave' | 'consigna', { antes: number | null; ahora: number | null }>
  aceptadasIncompletas: { antes: number; ahora: number }
}

/** C468 · Las dos corridas lado a lado, por tipo, en la muestra total y ponderadas (cada una con la composición de su banco). */
export function compararCorridas(antes: CorridaAnterior, ahora: CorridaAnterior): Comparacion {
  const filas: FilaComparada[] = []
  for (const tipo of [...TIPOS_DE_LA_MUESTRA, 'total']) {
    for (const cual of ['clave', 'consigna'] as const) {
      const de = (c: CorridaAnterior) => {
        const r = c.resumen.find((x) => x.tipo === tipo)
        const errores = r?.[cual] ?? 0
        const n = r?.n ?? 0
        return { errores, n, ic: wilson(errores, n) }
      }
      const a = de(antes)
      const b = de(ahora)
      const intervalos = !a.n || !b.n ? 'sin datos' : b.ic[1] < a.ic[0] ? 'bajó' : b.ic[0] > a.ic[1] ? 'subió' : 'se pisan'
      filas.push({ tipo, cual, antes: a, ahora: b, intervalos })
    }
  }
  const ponderar = (cual: 'clave' | 'consigna') => ({ antes: tasaPonderada(antes.resumen, antes.enElBanco, cual), ahora: tasaPonderada(ahora.resumen, ahora.enElBanco, cual) })
  const incompletas = (c: CorridaAnterior) => c.resumen.find((r) => r.tipo === 'total')?.aceptadasIncompletas ?? 0
  return { filas, ponderado: { clave: ponderar('clave'), consigna: ponderar('consigna') }, aceptadasIncompletas: { antes: incompletas(antes), ahora: incompletas(ahora) } }
}

export function lineasDeComparacion(c: Comparacion): string[] {
  const lado = (x: FilaComparada['antes']) => (x.n ? `${x.errores}/${x.n} = ${pct((100 * x.errores) / x.n)} (IC 95 % ${pct(x.ic[0])} a ${pct(x.ic[1])})` : 'sin datos')
  const dicho = { bajó: 'los intervalos se separan: bajó', subió: 'los intervalos se separan: subió', 'se pisan': 'los intervalos se pisan', 'sin datos': 'sin datos para comparar' }
  const tasa = (x: number | null) => (x === null ? 'sin datos' : pct(x))
  return [
    'Comparación con la corrida anterior (solo las servibles):',
    ...c.filas.map((f) => `  ${f.tipo === 'total' ? 'total de la muestra' : f.tipo} · ${f.cual}: antes ${lado(f.antes)} · ahora ${lado(f.ahora)} · ${dicho[f.intervalos]}`),
    ...(['clave', 'consigna'] as const).map((cual) => `  Ponderado por el banco de cada corrida (sin intervalo), ${cual}: antes ${tasa(c.ponderado[cual].antes)} · ahora ${tasa(c.ponderado[cual].ahora)}`),
    `  Cortas con aceptadas incompletas: antes ${c.aceptadasIncompletas.antes} · ahora ${c.aceptadasIncompletas.ahora}`,
  ]
}

export function rutaDeSalida(pedida: string | null, repo: string): string {
  const carpeta = resolve(pedida ?? join(tmpdir(), 'maestria-muestra-banco'))
  // Desde un worktree (.claude/worktrees/x), el repo es el checkout que lo contiene.
  const raiz = resolve(repo).split(`${sep}.claude${sep}worktrees${sep}`)[0]
  const desdeLaRaiz = relative(raiz.toLowerCase(), carpeta.toLowerCase())
  const afuera = desdeLaRaiz === '..' || desdeLaRaiz.startsWith(`..${sep}`) || isAbsolute(desdeLaRaiz)
  if (!afuera) throw new Error('--salida tiene que estar fuera del repo (es público y el detalle trae preguntas).')
  return carpeta
}

/** Sin `--env` se pide staging. `DB_TARGET` se borra: un valor olvidado en la terminal no puede llevar a producción. */
export function argumentosConEntorno(argv: string[], env: Record<string, string | undefined>): { argv: string[]; pedido: string } {
  delete env.DB_TARGET
  const flag = argv.find((a) => a.startsWith('--env='))
  return flag ? { argv, pedido: flag.slice('--env='.length) } : { argv: [...argv, '--env=staging'], pedido: 'staging' }
}

/**
 * El cliente de la base que solo deja leer: cualquier sentencia que no empiece con SELECT tira antes de salir, y la que pasa va
 * en una transacción READ ONLY (lo hace cumplir Postgres).
 */
export function soloLectura(sql: Sql): Sql {
  return ((partes: TemplateStringsArray, ...valores: unknown[]) => {
    if (!/^\s*SELECT\b/i.test(partes.join('?'))) throw new Error('Este script solo lee: la sentencia no es un SELECT.')
    return sql.transaction([sql(partes, ...valores)], { readOnly: true }).then((r) => r[0])
  }) as unknown as Sql
}

export interface Deps {
  sql: Sql
  /** Una llamada al juez. Lanza si falla. */
  juzgar(pedido: { sistema: string; prompt: string; maxSalida: number }): Promise<{ objeto: unknown; usage?: AiSdkUsage }>
  log(mensaje: string): void
  guardar(ruta: string, contenido: string): void
  /** Lee el JSON de `--comparar`. */
  leer?(ruta: string): string
  produccion: boolean
}

export interface Fila {
  id: number
  programa_id: number
  programa_slug?: string | null
  programa_nombre: string
  carrera: string
  nivel: string
  tema_nombre: string
  tipo: string
  pregunta: Record<string, unknown>
  creada_el?: string | Date | null
}

interface Resultado {
  id: number
  programaId: number
  tipo: string
  veredicto: Veredicto | null
  /** Las reglas de clave sin IA que la marcan (vacío si ninguna). */
  reglas: string[]
  /** Solo de las que fallaron, y solo en el JSON. */
  pregunta?: Record<string, unknown>
}

const usd = (n: number) => `USD ${n.toFixed(4)}`
const pct = (n: number) => `${n.toFixed(1)} %`

function promptDe(f: Fila): string {
  return `Nivel: ${f.nivel} · Carrera: ${f.carrera || '—'} · Materia: ${f.programa_nombre} · Tema: ${f.tema_nombre}\n\n${JSON.stringify(itemParaElJuez(f.tipo, f.pregunta))}`
}

export async function leerBanco(sql: Sql, programa: string | null): Promise<Fila[]> {
  const filas = (await sql`
    SELECT b.id, b.programa_id, p.slug AS programa_slug, p.nombre AS programa_nombre, p.carrera, p.nivel, b.tema_nombre, b.tipo, b.pregunta, b.creada_el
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

  // C468 · La anterior se lee y se valida antes de tocar la base y de gastar.
  let anterior: CorridaAnterior | null = null
  if (args.comparar !== null) {
    let texto: string
    try {
      if (!d.leer) throw new Error('sin lector')
      texto = d.leer(args.comparar)
    } catch {
      throw new Error(`--comparar: no se pudo leer «${args.comparar}».`)
    }
    anterior = leerCorridaAnterior(texto)
  }

  const todas = await leerBanco(soloLectura(d.sql), args.programa)
  const activas = filtrarCreadasDesde(todas, args.creadasDesde)
  // Lo que se le puede servir a un alumno y, además, lo que solo frenan las reglas de clave: para ver si el juez coincide.
  const banco = activas.filter((f) => {
    const motivo = motivoDeNoAptaParaElBanco(f.pregunta)
    return motivo === null || motivo === 'clave'
  })
  const desde = args.creadasDesde === null ? '' : ` creadas desde el ${args.creadasDesde}`
  if (banco.length === 0) throw new Error(`No hay preguntas activas en el banco${desde} para medir.`)
  // C365 · Las tasas y la lectura son de las servibles; las que marca una regla de clave van aparte y solo sirven para el cruce.
  const marcada = new Set(banco.filter((f) => motivoDeNoAptaParaElBanco(f.pregunta) === 'clave').map((f) => f.id))
  const contarPorTipo = (filas: Fila[]) => {
    const n: Record<string, number> = {}
    for (const f of filas) n[f.tipo] = (n[f.tipo] ?? 0) + 1
    return n
  }
  const enElBanco = contarPorTipo(banco.filter((f) => !marcada.has(f.id)))
  const marcadasEnElBanco = contarPorTipo(banco.filter((f) => marcada.has(f.id)))
  // C366 · Las servibles tienen su cupo entero; las marcadas van aparte y al final, así el tope corta primero con ellas.
  const muestra = [
    ...muestraEstratificada(banco.filter((f) => !marcada.has(f.id)), args.cuantas, args.semilla),
    ...muestraEstratificada(banco.filter((f) => marcada.has(f.id)), { total: args.marcadas }, args.semilla),
  ]

  if (desde) d.log(`Solo las${desde} (hora de Argentina): ${activas.length} de ${todas.length} activas.`)
  if (anterior) {
    d.log(`Se compara con «${args.comparar}»: ${anterior.resumen.find((r) => r.tipo === 'total')?.n} juzgadas.`)
    if (anterior.terminado === false) d.log('Aviso: esa corrida no terminó.')
    if ((anterior.modelo && anterior.modelo !== args.modelo) || (anterior.esfuerzo && anterior.esfuerzo !== args.esfuerzo)) {
      d.log(`Aviso: la juzgó ${anterior.modelo} (esfuerzo ${anterior.esfuerzo}) y esta ${args.modelo} (esfuerzo ${args.esfuerzo}): no se comparan parejo.`)
    }
  }
  d.log(`Banco: ${activas.length} activas, ${banco.length - marcada.size} servibles y ${marcada.size} marcadas por las reglas de clave. Semilla «${args.semilla}», juez ${args.modelo} (esfuerzo ${args.esfuerzo}).`)
  d.log('Por tipo (en la muestra / en el banco):')
  for (const t of TIPOS_DE_LA_MUESTRA) {
    const enMuestra = (son: boolean) => muestra.filter((f) => f.tipo === t && marcada.has(f.id) === son).length
    d.log(`  ${t}: servibles ${enMuestra(false)} / ${enElBanco[t] ?? 0} · marcadas por las reglas ${enMuestra(true)} / ${marcadasEnElBanco[t] ?? 0}`)
  }
  const otros = banco.filter((f) => !(TIPOS_DE_LA_MUESTRA as readonly string[]).includes(f.tipo)).length
  if (otros) d.log(`  otros tipos, fuera de la muestra: ${otros}`)
  for (const aviso of avisosDeMuestraCorta(enElBanco, args.cuantas)) d.log(aviso)
  d.log('Por programa (en la muestra):')
  for (const id of [...new Set(muestra.map((f) => f.programa_id))].sort((a, b) => a - b)) {
    const suyas = muestra.filter((f) => f.programa_id === id)
    d.log(`  ${suyas[0].programa_nombre} (id ${id}): ${suyas.length}`)
  }
  let entradaEstimada = 0
  for (const f of muestra) entradaEstimada += Math.ceil((SISTEMA_DEL_JUEZ_DEL_BANCO.length + promptDe(f).length) / 3) + EXTRA_ENTRADA_ESTIMADA
  const estimadoUsd = estimateCostUsd(args.modelo, entradaEstimada, muestra.length * SALIDA_ESTIMADA)
  d.log(`Estimado: ${usd(estimadoUsd)} por ${muestra.length} preguntas (${muestra.filter((f) => !marcada.has(f.id)).length} servibles y ${muestra.filter((f) => marcada.has(f.id)).length} marcadas) (${entradaEstimada} tokens de entrada y ${muestra.length * SALIDA_ESTIMADA} de salida, supuestos). Tope: USD ${args.topeUsd}.`)
  if (estimadoUsd > args.topeUsd) d.log('Aviso: el estimado pasa el tope; se va a cortar antes de terminar la muestra.')

  const resultados: Resultado[] = []
  let gastadoUsd = 0
  if (!args.correr) {
    d.log('\nEn seco: no llama a la IA ni escribe nada. Para medir: --correr.')
    return { estimadoUsd, gastadoUsd, juzgadas: 0 }
  }

  const archivo = join(carpeta, `muestra-banco-${d.produccion ? 'produccion' : 'staging'}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`)
  const lasServibles = () => resultados.filter((r) => !marcada.has(r.id))
  const lasMarcadas = () => resultados.filter((r) => marcada.has(r.id))
  // C364 · El juez «confirma» una regla solo si él ve un error de clave (no vale un error de consigna).
  const cruce = () => {
    const m = lasMarcadas()
    return { marcan: m.length, confirma: m.filter((r) => r.veredicto?.errorDeClave).length, sinJuzgar: m.filter((r) => !r.veredicto).length }
  }
  const guardar = (terminado: boolean) => {
    const resumen = agregarPorTipo(lasServibles())
    const comparacion = anterior ? compararCorridas(anterior, { resumen, enElBanco }) : null
    d.guardar(
      archivo,
      JSON.stringify(
        {
          terminado, modelo: args.modelo, esfuerzo: args.esfuerzo, semilla: args.semilla, programa: args.programa, creadasDesde: args.creadasDesde, comparar: args.comparar, topeUsd: args.topeUsd, gastadoUsd,
          enElBanco: { servibles: enElBanco, marcadasPorLasReglas: marcadasEnElBanco },
          muestra: { servibles: muestra.filter((f) => !marcada.has(f.id)).map((f) => f.id), marcadasPorLasReglas: muestra.filter((f) => marcada.has(f.id)).map((f) => f.id) },
          // `resumen`, `lectura` y `resultados` son solo de las servibles.
          resumen,
          lectura: lecturaDeLaMuestra(resumen),
          cruce: cruce(),
          comparacion,
          resultados: lasServibles(),
          marcadasPorLasReglas: lasMarcadas(),
        },
        null,
        2,
      ),
    )
  }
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
    const resultado: Resultado = { id: f.id, programaId: f.programa_id, tipo: f.tipo, veredicto: null, reglas: avisosDeClave(f.pregunta).map((a) => a.regla) }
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

  const servibles = lasServibles()
  const resumen = agregarPorTipo(servibles)
  const juzgadas = resumen[resumen.length - 1].n
  const tasa = (x: number, n: number) => {
    const [a, b] = wilson(x, n)
    return n ? `${x}/${n} = ${pct((100 * x) / n)} (IC 95 % ${pct(a)} a ${pct(b)})` : 'sin datos'
  }
  d.log('\nResultado (solo las servibles):')
  for (const r of resumen) d.log(`  ${r.tipo === 'total' ? 'total de la muestra estratificada (no es la tasa del banco)' : r.tipo}: ${r.n} juzgadas${r.sinJuzgar ? ` (${r.sinJuzgar} sin juzgar)` : ''} · clave ${tasa(r.clave, r.n)} · consigna ${tasa(r.consigna, r.n)}${r.aceptadasIncompletas ? ` · aceptadas incompletas ${r.aceptadasIncompletas}` : ''}`)
  for (const cual of ['clave', 'consigna'] as const) {
    const t = tasaPonderada(resumen, enElBanco, cual)
    if (t !== null) d.log(`  Ponderado por la composición del banco, error de ${cual}: ${pct(t)} (sin intervalo de confianza: los intervalos son los de cada fila)`)
  }
  if (args.creadasDesde !== null) d.log(`  Ojo: esos ponderados pesan con la composición de lo armado desde el ${args.creadasDesde}; las metas están definidas sobre el banco entero.`)
  d.log(`Lectura (metas: clave ${META_DE_CLAVE} %, consigna ${META_DE_CONSIGNA} %):`)
  for (const l of lecturaDeLaMuestra(resumen)) d.log(`  ${l.tipo}: clave ${l.clave} · consigna ${l.consigna}`)
  if (anterior) for (const l of lineasDeComparacion(compararCorridas(anterior, { resumen, enElBanco }))) d.log(l)
  const c = cruce()
  d.log(`Marcadas por las reglas (fuera de las tasas y de la lectura): Las reglas marcan ${c.marcan}; el juez confirma ${c.confirma} (error de clave según el juez)${c.sinJuzgar ? `, ${c.sinJuzgar} sin juzgar` : ''}.`)
  // Las que no se juzgaron van aparte: si fueran justo las malas, las tasas de arriba se quedan cortas.
  const total = resumen[resumen.length - 1]
  if (total.sinJuzgar) {
    const hasta = (x: number) => pct((100 * (x + total.sinJuzgar)) / servibles.length)
    d.log(`Sin juzgar: ${total.sinJuzgar} de ${servibles.length} intentadas (ids ${servibles.filter((r) => !r.veredicto).map((r) => r.id).join(', ')}). No entran en las tasas; si todas tuvieran error: clave hasta ${hasta(total.clave)}, consigna hasta ${hasta(total.consigna)}.`)
  }
  if (resultados.length < muestra.length) d.log(`No se llegó a intentar ${muestra.length - resultados.length} de las ${muestra.length} de la muestra.`)
  const fallaron = servibles.filter((r) => r.pregunta)
  d.log(`\nFallaron ${fallaron.length} de las servibles:`)
  for (const r of fallaron) {
    const v = r.veredicto as Veredicto
    // Sin el motivo: es texto libre del modelo y puede citar el enunciado. Está en el JSON.
    const que = soloAceptadasIncompletas(r.tipo, v) ? 'aceptadas incompletas' : [v.errorDeClave ? 'clave' : null, v.errorDeConsigna ? 'consigna' : null].filter(Boolean).join(' y ')
    const clases = [v.masDeUnaCorrecta ? 'más de una correcta' : null, v.faltaInformacion ? 'falta información' : null, v.ambigua ? 'ambigua' : null].filter(Boolean)
    d.log(`  id ${r.id} · ${r.tipo} · ${que}${clases.length ? ` (${clases.join(', ')})` : ''}`)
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
  const { argv, pedido } = argumentosConEntorno(process.argv.slice(2), process.env)
  // db-target lee la bandera de process.argv.
  if (!process.argv.some((a) => a.startsWith('--env='))) process.argv.push(`--env=${pedido}`)
  const args = leerArgumentos(argv)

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
    leer: (ruta) => readFileSync(ruta, 'utf8'),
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
