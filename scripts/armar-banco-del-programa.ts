/**
 * COM2c · Armar el banco de preguntas de un programa compartido (C266, C268). Un lote es UNA unidad.
 *
 *   npx tsx scripts/armar-banco-del-programa.ts --programa=<id o slug> --estimar                  (sin IA y sin escribir)
 *   npx tsx scripts/armar-banco-del-programa.ts --programa=<id o slug> --unidad=2 --estimar
 *   npx tsx scripts/armar-banco-del-programa.ts --programa=<id o slug> --unidad=2 --real --max-usd=1.5
 *
 * - VA A STAGING POR DEFECTO (`--env=staging`, `scripts/lib/db-target.ts`). Si el destino resulta ser producción, se niega.
 * - `--estimar` (y cualquier corrida sin `--real`) imprime la estimación: no construye ningún modelo, no gasta y no escribe.
 * - Para llamar a la IA hacen falta `--real` Y `--max-usd=<n>` a la vez, más `--unidad=<n>` (desde 1).
 * - Se niega, antes de la primera llamada, si `generar_cuestionario` o `verificar_pregunta` resuelven a Google (Gemini en USD 0).
 * - Corta cuando lo gastado (tokens × `MODEL_PRICING_USD_PER_MTOK`, un piso: no ve el pensamiento) llega al tope. El lote queda
 *   `cortado` con lo que ya entró, que está verificado.
 * - Genera con `generateQuiz` y el verificador en `soloVerificadas`, tema por tema, con lo que ya hay del tema como
 *   `previousQuestions`. Lo que sale entra por `sumarAlBanco(..., 'lote')`.
 * - El gasto queda en `ai_usage_log` con `endpoint = 'banco_programa'` (generación y verificador), `is_guest = false`, a nombre del
 *   admin ficticio de staging (`--usuario=`, por defecto `stg-admin-qa`; lo crea `scripts/qa/admin-de-prueba-staging.ts`).
 *
 * - Si el proceso recibe SIGINT o SIGTERM, corta (como si hubiera llegado al tope), cierra el lote como `cortado` con lo gastado
 *   y sale. Un segundo Ctrl+C sale en el acto. Un lote que igual quedó `corriendo` (kill -9, corte de luz) bloquea el programa:
 *   `--rescatar-lote=<id>` lo pasa a `fallido`, solo si está `corriendo` hace más de 15 minutos. Va a staging por defecto; contra
 *   producción pide la misma confirmación de `db-target` (`CONFIRM_PRODUCTION=<proyecto>` o escribir el id).
 * - MARGEN DEL TOPE: el corte se decide al terminar una llamada, así que lo que ya estaba en vuelo igual se cobra. El gasto
 *   puede pasar el tope por, como mucho, una generación más su verificación (las llamadas en vuelo de cada tema; ver CX4 para
 *   el costo de una generación con su verificación). Con `--max-usd` chico en relación con esa suma, el exceso es proporcionalmente
 *   grande: poné el tope con ese margen en cuenta. Además el gasto es un piso (no ve el pensamiento del modelo).
 *
 * Ningún precio vive acá: salen de `lib/ai-usage.ts` y de las filas medidas de `ai_usage_log`.
 */
import type { Sql } from './lib/db-target'
import {
  estimarCostoDelBanco,
  PREGUNTAS_POR_TEMA_DEL_BANCO,
  type CostosDelBanco,
  type EstimacionDelBanco,
  type TemaDelBanco,
} from '../lib/programas-compartidos-banco'
import {
  armarLote,
  generarTemaConIA,
  textoDelDesglose,
  MINUTOS_PARA_RESCATAR_UN_LOTE,
  preguntasDelTema,
  seleccionarTemas,
  calibracionDelBanco,
  stockDelPrograma,
  sumarAlBanco,
  type ContextoDelLote,
  type DepsDelLote,
  type EstadoDelLote,
  type FilaDeUso,
  type LlamadaDeIA,
  type ProgramaDelLote,
  type ResultadoDelScript,
} from '../lib/programas-compartidos-banco-server'

// COM2g · El armado de un lote vive en `lib/programas-compartidos-banco-server.ts` y lo comparten este script y la ruta del admin.
// Se re-exporta para que los tests y quien importaba desde acá sigan igual.
export { armarLote, seleccionarTemas }
export type { ContextoDelLote, EstadoDelLote, FilaDeUso, LlamadaDeIA, ProgramaDelLote, ResultadoDelScript }

// ─── Argumentos ──────────────────────────────────────────────────────────────

export interface Argumentos {
  programa: string
  unidad: number | null
  estimar: boolean
  real: boolean
  maxUsd: number | null
  usuario: string
  /** Pasa a `fallido` un lote colgado en `corriendo` (más de 15 minutos). Excluye todo lo demás. */
  rescatarLote: number | null
}

export { MINUTOS_PARA_RESCATAR_UN_LOTE }

export const USUARIO_DE_PRUEBA = 'stg-admin-qa'

const valorDe = (argv: string[], nombre: string): string | undefined => argv.find((a) => a.startsWith(`--${nombre}=`))?.slice(nombre.length + 3)

export function leerArgumentos(argv: string[]): Argumentos {
  const crudoRescate = valorDe(argv, 'rescatar-lote')
  if (crudoRescate !== undefined) {
    const id = Number(crudoRescate)
    if (!Number.isInteger(id) || id < 1) throw new Error('--rescatar-lote tiene que ser el id (entero desde 1) de un lote.')
    if (argv.includes('--real') || argv.includes('--estimar')) throw new Error('--rescatar-lote va solo: no se combina con --real ni --estimar.')
    return { programa: '', unidad: null, estimar: false, real: false, maxUsd: null, usuario: valorDe(argv, 'usuario') ?? USUARIO_DE_PRUEBA, rescatarLote: id }
  }
  const programa = (valorDe(argv, 'programa') ?? '').trim()
  if (!programa) throw new Error('Falta --programa=<id o slug>.')
  const real = argv.includes('--real')
  const estimar = argv.includes('--estimar')
  if (real && estimar) throw new Error('--estimar no gasta ni escribe: no se combina con --real.')

  const crudoUnidad = valorDe(argv, 'unidad')
  let unidad: number | null = null
  if (crudoUnidad !== undefined) {
    unidad = Number(crudoUnidad)
    if (!Number.isInteger(unidad) || unidad < 1) throw new Error('--unidad tiene que ser un número entero desde 1.')
  }

  const crudoTope = valorDe(argv, 'max-usd')
  let maxUsd: number | null = null
  if (crudoTope !== undefined) {
    maxUsd = Number(crudoTope)
    if (!(maxUsd > 0) || !Number.isFinite(maxUsd)) throw new Error('--max-usd tiene que ser un número mayor que 0.')
  }
  if (real) {
    if (maxUsd === null) throw new Error('--real exige --max-usd=<n>: sin tope no se llama a la IA.')
    if (unidad === null) throw new Error('--real exige --unidad=<n>: un lote es una unidad.')
  }
  return { programa, unidad, estimar, real, maxUsd, usuario: valorDe(argv, 'usuario') ?? USUARIO_DE_PRUEBA, rescatarLote: null }
}

// ─── El gasto y el corte ─────────────────────────────────────────────────────

/** Una fila de `ai_usage_log`. Nunca lanza: un problema de anotación no tira el lote. */
export async function escribirUso(sql: Sql, fila: FilaDeUso): Promise<void> {
  try {
    await sql`
      INSERT INTO ai_usage_log (user_id, is_guest, endpoint, model, status, input_tokens, output_tokens, estimated_cost_usd, created_at)
      VALUES (${fila.userId}, ${fila.isGuest}, ${fila.endpoint}, ${fila.model}, ${fila.status}, ${fila.inputTokens}, ${fila.outputTokens}, ${fila.costUsd}, NOW())
    `
  } catch (error) {
    console.error(`[banco] no se pudo anotar el uso: ${error instanceof Error ? error.message : error}`)
  }
}

// ─── El lote ─────────────────────────────────────────────────────────────────

/** Lo del script además de lo que comparte con la ruta: cargar el programa, leer los costos. */
export interface DepsDelScript extends DepsDelLote {
  cargarPrograma(clave: string): Promise<ProgramaDelLote | null>
  costos(programaId: number): Promise<CostosDelBanco>
  /** Engancha lo que hay que hacer al recibir SIGINT/SIGTERM. Devuelve cómo soltarlo. */
  alInterrumpir(alRecibir: () => void): () => void
  /** Pasa a `fallido` un lote `corriendo` de más de 15 minutos. */
  rescatarLote(id: number): Promise<'rescatado' | 'reciente' | 'no-existe' | 'no-corriendo'>
}

const dolar = (n: number) => `USD ${n.toFixed(4)}`

function imprimirEstimacion(d: DepsDelScript, programa: ProgramaDelLote, temas: TemaDelBanco[], e: EstimacionDelBanco, unidad: number | null, faltan: number) {
  d.log(`Programa: ${programa.nombre} (id ${programa.id}${programa.slug ? `, ${programa.slug}` : ''})${unidad ? ` · unidad ${unidad}` : ' · todas las unidades'}`)
  d.log(`${temas.length} temas:`)
  for (const t of temas) d.log(`  - ${t.unidadNombre} / ${t.temaNombre}`)
  d.log(`Faltan ${faltan} preguntas (la meta son ${PREGUNTAS_POR_TEMA_DEL_BANCO} por tema) → ${e.generaciones} generaciones (con el descarte del verificador, la dedup y BW0).`)
  d.log(`Estimado: ${dolar(e.medianaUsd)} de mediana, ${dolar(e.p90Usd)} de p90${e.sinMedir ? ' (sin medir: no hay lotes de este modelo, puede quedar corto)' : ''}.`)
}

/** La corrida entera, con todo lo de afuera inyectado (los tests la usan con la IA simulada). */
export async function ejecutar(argv: string[], d: DepsDelScript): Promise<ResultadoDelScript | null> {
  const args = leerArgumentos(argv)
  if (args.rescatarLote !== null) {
    const r = await d.rescatarLote(args.rescatarLote)
    if (r === 'no-existe') throw new Error(`El lote ${args.rescatarLote} no existe.`)
    if (r === 'no-corriendo') throw new Error(`El lote ${args.rescatarLote} no está «corriendo»: no hay nada que rescatar.`)
    if (r === 'reciente') throw new Error(`El lote ${args.rescatarLote} empezó hace menos de ${MINUTOS_PARA_RESCATAR_UN_LOTE} minutos: puede seguir andando. Probá más tarde.`)
    d.log(`Lote ${args.rescatarLote} rescatado: pasó a «fallido».`)
    return null
  }
  const programa = await d.cargarPrograma(args.programa)
  if (!programa) throw new Error(`No encuentro el programa «${args.programa}» (probé por id y por slug).`)
  const temas = seleccionarTemas(programa.temario, args.unidad)
  if (temas.length === 0) throw new Error('El programa no tiene temas para armar.')
  // L12.1 · Lo que falta, como la pantalla del admin.
  let faltan = 0
  for (const t of temas) faltan += Math.max(0, PREGUNTAS_POR_TEMA_DEL_BANCO - (await d.stockDeTema(programa.id, t.temaClave)).activas)
  const estimacion = estimarCostoDelBanco({ temas: temas.length, porTema: PREGUNTAS_POR_TEMA_DEL_BANCO, preguntas: faltan, costos: await d.costos(programa.id) })
  imprimirEstimacion(d, programa, temas, estimacion, args.unidad, faltan)

  // Sin `--real --max-usd` se termina acá: ningún modelo, ninguna escritura.
  if (!args.real || args.maxUsd === null) {
    d.log('\nEn seco: no escribe nada ni llama a la IA. Para armar: --unidad=<n> --real --max-usd=<tope>.')
    return null
  }
  if (programa.institucionId == null) d.log('Aviso: el programa no tiene instituto; el banco solo lo sirve el portal de un instituto.')
  if (estimacion.p90Usd > args.maxUsd) d.log(`Aviso: el estimado p90 (${dolar(estimacion.p90Usd)}) supera el tope: el lote se corta al llegar a ${dolar(args.maxUsd)}.`)

  // La guardia, antes de la primera llamada y antes de abrir el lote.
  for (const uso of ['generar_cuestionario', 'verificar_pregunta'] as const) {
    if (d.modeloPara(uso).proveedor === 'google') {
      throw new Error(`El uso «${uso}» resuelve a Google: el banco no se arma con Gemini (la tanda lo tiene en USD 0). Fijá MAESTRIA_MODELO_* a un modelo de Anthropic.`)
    }
  }

  const r = await armarLote({ programa, temas, unidad: args.unidad as number, maxUsd: args.maxUsd, usuario: args.usuario, estimacion }, d)
  d.log(`\nLote ${r.estado}: ${r.preguntasNuevas} preguntas nuevas, ${textoDelDesglose(r.desglose)}, ${r.despuesDeVerificar} después de verificar, ${dolar(r.gastadoUsd)} de ${dolar(args.maxUsd)}.\nAnotá el gasto en el informe de la tanda ahora.`)
  return r
}

// ─── Lo de verdad (base, IA) ─────────────────────────────────────────────────

async function armarDepsReales(sql: Sql, usuario: string): Promise<DepsDelScript> {
  const modelos = await import('../lib/modelos-ia')
  const uso = await import('../lib/ai-usage')
  return {
    modeloPara: (cual) => ({ proveedor: modelos.modeloPara(cual).proveedor, id: modelos.idModeloPara(cual) }),
    cargarPrograma: async (clave) => {
      const filas = (/^\d+$/.test(clave)
        ? await sql`SELECT id, slug, nombre, carrera, nivel, anio, institucion_id, temario FROM programas_compartidos WHERE id = ${Number(clave)} LIMIT 1`
        : await sql`SELECT id, slug, nombre, carrera, nivel, anio, institucion_id, temario FROM programas_compartidos WHERE slug = ${clave} LIMIT 1`) as {
        id: number
        slug: string | null
        nombre: string
        carrera: string
        nivel: string
        anio: number | null
        institucion_id: number | null
        temario: unknown
      }[]
      const f = filas[0]
      return f ? { id: Number(f.id), slug: f.slug, nombre: f.nombre, carrera: f.carrera, nivel: f.nivel, anio: f.anio, institucionId: f.institucion_id, temario: f.temario } : null
    },
    costos: async (programaId) => {
      const calibracion = await calibracionDelBanco(programaId, modelos.idModeloPara('generar_cuestionario'))
      const { CONSULTA_DE_COSTOS, costosDeFilas } = await import('../lib/capacidad-del-piloto')
      const { costosPorTarifa } = await import('../lib/programas-compartidos-banco')
      const filas = (await sql.query(CONSULTA_DE_COSTOS, [90])) as Parameters<typeof costosDeFilas>[0]
      return { ...(costosDeFilas(filas) ?? costosPorTarifa(uso.estimateCostUsd, modelos.idModeloPara('generar_cuestionario'), modelos.idModeloPara('verificar_pregunta'))), calibracion, sinMedir: !calibracion }
    },
    stockDeTema: async (programaId, temaClave) => {
      const stock = (await stockDelPrograma(programaId)).find((s) => s.temaClave === temaClave)
      const previas = (await preguntasDelTema(programaId, temaClave)).map((p) => String(p.pregunta.question ?? '')).filter(Boolean)
      return { activas: stock?.activas ?? 0, previas }
    },
    abrirLote: async (l) => {
      try {
        const filas = (await sql`
          INSERT INTO banco_programa_lotes (programa_id, unidad_clave, pedido_por, estimado_usd, tope_usd)
          VALUES (${l.programaId}, ${l.unidadClave}, ${l.pedidoPor}, ${l.estimadoUsd}, ${l.topeUsd})
          RETURNING id
        `) as { id: number }[]
        return Number(filas[0].id)
      } catch (error) {
        if ((error as { code?: string }).code === '23505') throw new Error('Ya hay un lote «corriendo» para este programa (uno solo a la vez).')
        throw error
      }
    },
    cerrarLote: async (id, c) => {
      await sql`
        UPDATE banco_programa_lotes
        SET estado = ${c.estado}, gastado_usd = ${c.gastadoUsd}, preguntas_nuevas = ${c.preguntasNuevas}, descartadas = ${c.descartadas}, terminado_el = NOW()
        WHERE id = ${id}
      `
    },
    sumar: (programaId, preguntas, origen) => sumarAlBanco(programaId, preguntas, origen),
    generarTema: generarTemaConIA,
    precio: uso.estimateCostUsd,
    anotarUso: (fila) => escribirUso(sql, { ...fila, userId: usuario }),
    log: (m) => console.log(m),
    alInterrumpir: (alRecibir) => {
      const manejador = () => {
        if (interrumpido) process.exit(130)
        interrumpido = true
        alRecibir()
      }
      let interrumpido = false
      process.on('SIGINT', manejador)
      process.on('SIGTERM', manejador)
      return () => {
        process.off('SIGINT', manejador)
        process.off('SIGTERM', manejador)
      }
    },
    rescatarLote: async (id) => {
      const rescatados = (await sql`
        UPDATE banco_programa_lotes
        SET estado = 'fallido', terminado_el = NOW()
        WHERE id = ${id} AND estado = 'corriendo' AND empezado_el < NOW() - make_interval(mins => ${MINUTOS_PARA_RESCATAR_UN_LOTE})
        RETURNING id
      `) as unknown[]
      if (rescatados.length > 0) return 'rescatado'
      const filas = (await sql`SELECT estado FROM banco_programa_lotes WHERE id = ${id}`) as { estado: string }[]
      if (filas.length === 0) return 'no-existe'
      return filas[0].estado === 'corriendo' ? 'reciente' : 'no-corriendo'
    },
  }
}

async function main() {
  const argv = process.argv.slice(2)
  // Staging por defecto: sin `--env` ni DB_TARGET, se pide staging.
  if (!argv.some((a) => a.startsWith('--env=')) && !process.env.DB_TARGET) process.argv.push('--env=staging')
  const args = leerArgumentos(argv.filter((a) => !a.startsWith('--env=')))

  const { resolveDbTarget } = await import('./lib/db-target')
  const rescate = args.rescatarLote !== null
  // El rescate escribe: contra producción pide la confirmación de db-target (CONFIRM_PRODUCTION), no hay otra vía.
  const target = await resolveDbTarget({ action: rescate ? `rescatar el lote ${args.rescatarLote}` : `armar el banco del programa ${args.programa}`, destructive: args.real || rescate })
  if (target.isRealProduction && !rescate) throw new Error('Este script no corre contra producción. Usá --env=staging.')

  if (args.real) {
    const { cargarClavesDeIA } = await import('./qa/lib/entorno')
    cargarClavesDeIA()
    if (!process.env.ANTHROPIC_API_KEY && !process.env.AI_GATEWAY_API_KEY) throw new Error('No hay ANTHROPIC_API_KEY ni AI_GATEWAY_API_KEY: el armado real no corre.')
    const admin = (await target.sql`SELECT id FROM users WHERE id = ${args.usuario} LIMIT 1`) as unknown[]
    if (admin.length === 0) throw new Error(`No existe el usuario «${args.usuario}» en este destino: corré scripts/qa/admin-de-prueba-staging.ts primero.`)
  }

  const contar = async () => {
    const [u] = (await target.sql`SELECT COUNT(*)::int AS n FROM ai_usage_log`) as { n: number }[]
    let lotes: number | null = null
    try {
      const [l] = (await target.sql`SELECT COUNT(*)::int AS n FROM banco_programa_lotes`) as { n: number }[]
      lotes = l.n
    } catch {
      lotes = null
    }
    return `ai_usage_log: ${u.n} filas · banco_programa_lotes: ${lotes ?? 'sin la 080'}`
  }
  const antes = args.real || rescate ? null : await contar()
  if (antes) console.log(`Antes   → ${antes}`)

  await ejecutar(argv.filter((a) => !a.startsWith('--env=')), await armarDepsReales(target.sql, args.usuario))

  if (antes) console.log(`Después → ${await contar()}`)
}

// Solo corre como script: los tests importan lo de arriba sin disparar nada.
if (/armar-banco-del-programa\.ts$/.test((process.argv[1] ?? '').replace(/\\/g, '/')) && !process.env.VITEST) {
  main().catch((e) => {
    console.error(`[ERROR] ${e instanceof Error ? e.message : e}`)
    process.exit(1)
  })
}
