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
  temasDelPrograma,
  type CostosDelBanco,
  type EstimacionDelBanco,
  type TemaDelBanco,
} from '../lib/programas-compartidos-banco'
import { preguntasDelTema, stockDelPrograma, sumarAlBanco, type PreguntaParaSumar, type ResultadoDeSumar } from '../lib/programas-compartidos-banco-server'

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

/** Un lote `corriendo` más nuevo que esto todavía puede estar andando: no se rescata. */
export const MINUTOS_PARA_RESCATAR_UN_LOTE = 15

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

// ─── Temas ───────────────────────────────────────────────────────────────────

/** Los temas del programa, o solo los de la unidad `unidad` (desde 1, en el orden del temario). */
export function seleccionarTemas(temario: unknown, unidad: number | null): TemaDelBanco[] {
  const temas = temasDelPrograma(temario)
  if (unidad === null) return temas
  const unidades = [...new Set(temas.map((t) => t.unidadClave))]
  const clave = unidades[unidad - 1]
  if (!clave) throw new Error(`El programa tiene ${unidades.length} unidad(es): la unidad ${unidad} no existe.`)
  return temas.filter((t) => t.unidadClave === clave)
}

// ─── El gasto y el corte ─────────────────────────────────────────────────────

export interface FilaDeUso {
  userId: string
  isGuest: boolean
  endpoint: 'banco_programa'
  model: string
  status: 'ok' | 'error'
  inputTokens: number
  outputTokens: number
  costUsd: number
}

export interface LlamadaDeIA {
  uso: 'generar_cuestionario' | 'verificar_pregunta'
  modelo: string
  entrada: number
  salida: number
  ok: boolean
}

/** Lo que recibe quien llama a la IA: la señal de corte y cómo anotar cada llamada. */
export interface ContextoDelLote {
  señal: AbortSignal
  /** Anota una llamada (tokens × tarifa), suma al gasto y, si llega al tope, corta el lote. Devuelve el costo de esa llamada. */
  cobrar(llamada: LlamadaDeIA): number
  /** Modelos que van a anotarse. */
  modeloDeGeneracion: string
  modeloDelVerificador: string
}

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

export interface ProgramaDelLote {
  id: number
  slug: string | null
  nombre: string
  carrera: string
  nivel: string
  anio: number | null
  institucionId: number | null
  temario: unknown
}

export type EstadoDelLote = 'terminado' | 'cortado' | 'fallido'

export interface ResultadoDelScript {
  estado: EstadoDelLote
  gastadoUsd: number
  preguntasNuevas: number
  descartadas: number
  estimacion: EstimacionDelBanco
}

export interface DepsDelScript {
  /** El modelo de un uso. Solo se llama con `--real --max-usd`: es lo que «construye» un modelo. */
  modeloPara(uso: 'generar_cuestionario' | 'verificar_pregunta'): { proveedor: 'google' | 'anthropic'; id: string }
  cargarPrograma(clave: string): Promise<ProgramaDelLote | null>
  costos(): Promise<CostosDelBanco>
  stockDeTema(programaId: number, temaClave: string): Promise<{ activas: number; previas: string[] }>
  abrirLote(lote: { programaId: number; unidadClave: string | null; pedidoPor: string; estimadoUsd: number; topeUsd: number }): Promise<number>
  cerrarLote(id: number, cierre: { estado: EstadoDelLote; gastadoUsd: number; preguntasNuevas: number; descartadas: number }): Promise<void>
  sumar(programaId: number, preguntas: PreguntaParaSumar[], origen: 'lote'): Promise<ResultadoDeSumar>
  generarTema(args: { programa: ProgramaDelLote; tema: TemaDelBanco; cantidad: number; previas: string[]; ctx: ContextoDelLote }): Promise<{ preguntas: PreguntaParaSumar[]; descartadas: number }>
  precio(modelo: string, entrada: number, salida: number): number
  anotarUso(fila: FilaDeUso): Promise<void>
  log(mensaje: string): void
  /** Engancha lo que hay que hacer al recibir SIGINT/SIGTERM. Devuelve cómo soltarlo. */
  alInterrumpir(alRecibir: () => void): () => void
  /** Pasa a `fallido` un lote `corriendo` de más de 15 minutos. */
  rescatarLote(id: number): Promise<'rescatado' | 'reciente' | 'no-existe' | 'no-corriendo'>
}

const dolar = (n: number) => `USD ${n.toFixed(4)}`

function imprimirEstimacion(d: DepsDelScript, programa: ProgramaDelLote, temas: TemaDelBanco[], e: EstimacionDelBanco, unidad: number | null) {
  d.log(`Programa: ${programa.nombre} (id ${programa.id}${programa.slug ? `, ${programa.slug}` : ''})${unidad ? ` · unidad ${unidad}` : ' · todas las unidades'}`)
  d.log(`${temas.length} temas:`)
  for (const t of temas) d.log(`  - ${t.unidadNombre} / ${t.temaNombre}`)
  d.log(`${PREGUNTAS_POR_TEMA_DEL_BANCO} preguntas por tema → ${e.generaciones} generaciones (con el descarte del verificador, la dedup y BW0).`)
  d.log(`Estimado: ${dolar(e.medianaUsd)} de mediana, ${dolar(e.p90Usd)} de p90${e.sinMedir ? ' (sin medir: sale de la tarifa con tokens supuestos)' : ''}.`)
}

/** C266 · Un lote: tema por tema, hasta el tope. */
export async function armarLote(entrada: { programa: ProgramaDelLote; temas: TemaDelBanco[]; unidad: number; maxUsd: number; usuario: string; estimacion: EstimacionDelBanco }, d: DepsDelScript): Promise<ResultadoDelScript> {
  const { programa, temas, maxUsd, usuario, estimacion } = entrada
  const controlador = new AbortController()
  let gastado = 0
  const anotaciones: Promise<void>[] = []
  const gen = d.modeloPara('generar_cuestionario')
  const ver = d.modeloPara('verificar_pregunta')

  const ctx: ContextoDelLote = {
    señal: controlador.signal,
    modeloDeGeneracion: gen.id,
    modeloDelVerificador: ver.id,
    cobrar: (llamada) => {
      const costo = d.precio(llamada.modelo, llamada.entrada, llamada.salida)
      gastado += costo
      anotaciones.push(d.anotarUso({ userId: usuario, isGuest: false, endpoint: 'banco_programa', model: llamada.modelo, status: llamada.ok ? 'ok' : 'error', inputTokens: llamada.entrada, outputTokens: llamada.salida, costUsd: costo }))
      if (gastado >= maxUsd && !controlador.signal.aborted) {
        d.log(`Tope de gasto alcanzado (${dolar(gastado)} de ${dolar(maxUsd)}): se corta.`)
        controlador.abort()
      }
      return costo
    },
  }

  const unidadClave = temas[0]?.unidadClave ?? null
  const soltar = d.alInterrumpir(() => {
    if (!controlador.signal.aborted) {
      d.log('\nInterrumpido: se corta y se cierra el lote como «cortado».')
      controlador.abort()
    }
  })
  const id = await d.abrirLote({ programaId: programa.id, unidadClave, pedidoPor: usuario, estimadoUsd: estimacion.p90Usd, topeUsd: maxUsd })
  let nuevas = 0
  let descartadas = 0
  try {
    for (const tema of temas) {
      if (controlador.signal.aborted) break
      const { activas, previas } = await d.stockDeTema(programa.id, tema.temaClave)
      const cantidad = PREGUNTAS_POR_TEMA_DEL_BANCO - activas
      if (cantidad <= 0) {
        d.log(`  ${tema.temaNombre}: ya tiene ${activas}, se saltea.`)
        continue
      }
      const r = await d.generarTema({ programa, tema, cantidad, previas, ctx })
      const sumado = r.preguntas.length ? await d.sumar(programa.id, r.preguntas, 'lote') : null
      const entraron = sumado?.nuevas ?? 0
      nuevas += entraron
      descartadas += r.descartadas + (r.preguntas.length - entraron)
      d.log(`  ${tema.temaNombre}: ${entraron} nuevas, ${r.descartadas + (r.preguntas.length - entraron)} descartadas. Gastado: ${dolar(gastado)}.`)
    }
    await Promise.all(anotaciones)
    const estado: EstadoDelLote = controlador.signal.aborted ? 'cortado' : 'terminado'
    await d.cerrarLote(id, { estado, gastadoUsd: gastado, preguntasNuevas: nuevas, descartadas })
    return { estado, gastadoUsd: gastado, preguntasNuevas: nuevas, descartadas, estimacion }
  } catch (error) {
    await Promise.allSettled(anotaciones)
    await d.cerrarLote(id, { estado: 'fallido', gastadoUsd: gastado, preguntasNuevas: nuevas, descartadas }).catch(() => {})
    throw error
  } finally {
    soltar()
  }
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
  const estimacion = estimarCostoDelBanco({ temas: temas.length, porTema: PREGUNTAS_POR_TEMA_DEL_BANCO, costos: await d.costos() })
  imprimirEstimacion(d, programa, temas, estimacion, args.unidad)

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
  d.log(`\nLote ${r.estado}: ${r.preguntasNuevas} preguntas nuevas, ${r.descartadas} descartadas, ${dolar(r.gastadoUsd)} de ${dolar(args.maxUsd)}.\nAnotá el gasto en el informe de la tanda ahora.`)
  return r
}

// ─── Lo de verdad (base, IA) ─────────────────────────────────────────────────

/**
 * La generación de verdad de UN tema: `generateQuiz` con el verificador en `soloVerificadas`. Junta cada pregunta apenas sale
 * (así, si el tope corta, lo ya verificado igual se conserva) y cobra cada llamada al contexto del lote.
 */
async function generarTemaConIA(args: { programa: ProgramaDelLote; tema: TemaDelBanco; cantidad: number; previas: string[]; ctx: ContextoDelLote }): Promise<{ preguntas: PreguntaParaSumar[]; descartadas: number }> {
  const { programa, tema, cantidad, previas, ctx } = args
  const { generateQuiz } = await import('../lib/quiz-generation')
  const { esVerificable } = await import('../lib/verificar-pregunta')
  const estados = new Map<string, string>()
  const preguntas: PreguntaParaSumar[] = []
  let descartadas = 0
  try {
    await generateQuiz(
      {
        subject: programa.nombre,
        subjectUnits: [{ name: tema.unidadNombre, topics: [{ name: tema.temaNombre }] }],
        topics: [{ id: 'banco-1', name: tema.temaNombre }],
        mode: 'practico',
        previousQuestions: previas.map((question) => ({ question })),
        questionCount: Math.min(50, Math.max(1, cantidad)),
        nivel: programa.nivel,
        grado: programa.anio ? String(programa.anio) : undefined,
        carrera: programa.carrera,
        difficulty: 'intermedio',
        explicitQuestionTypes: [],
      },
      (usage) => {
        ctx.cobrar({ uso: 'generar_cuestionario', modelo: ctx.modeloDeGeneracion, entrada: usage?.inputTokens ?? 0, salida: usage?.outputTokens ?? 0, ok: true })
      },
      { descarte: () => void descartadas++ },
      {
        signal: ctx.señal,
        verificador: {
          soloVerificadas: true,
          alUso: ({ ok, usage }) => {
            ctx.cobrar({ uso: 'verificar_pregunta', modelo: ctx.modeloDelVerificador, entrada: usage?.inputTokens ?? 0, salida: usage?.outputTokens ?? 0, ok })
          },
          alVeredicto: ({ pregunta, estado }) => {
            estados.set(String(pregunta.question ?? ''), estado)
          },
        },
        enVivo: {
          alPregunta: ({ pregunta, sinVerificar }) => {
            const q = pregunta as unknown as Record<string, unknown>
            if (sinVerificar) {
              descartadas++
              return
            }
            const estado = estados.get(String(q.question ?? ''))
            // Una verificable solo entra con veredicto «ok»; el resto de los tipos no tiene clave única (`no_aplica`).
            const verificacion = esVerificable(q as { type?: string }) ? (estado === 'ok' ? 'ok' : null) : 'no_aplica'
            if (!verificacion) {
              descartadas++
              return
            }
            preguntas.push({ unidadNombre: tema.unidadNombre, temaNombre: tema.temaNombre, pregunta: q, verificacion, modelo: ctx.modeloDeGeneracion })
          },
        },
      },
    )
  } catch (error) {
    // Un corte por el tope no es un error: lo que ya salió verificado se conserva. Cualquier otra cosa sí.
    if (!ctx.señal.aborted) throw error
  }
  return { preguntas, descartadas }
}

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
    costos: async () => {
      const { CONSULTA_DE_COSTOS, costosDeFilas } = await import('../lib/capacidad-del-piloto')
      const { costosPorTarifa } = await import('../lib/programas-compartidos-banco')
      const filas = (await sql.query(CONSULTA_DE_COSTOS, [90])) as Parameters<typeof costosDeFilas>[0]
      return costosDeFilas(filas) ?? costosPorTarifa(uso.estimateCostUsd, modelos.idModeloPara('generar_cuestionario'), modelos.idModeloPara('verificar_pregunta'))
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
