import { sql } from '@/lib/db'
import { huellaDePregunta } from '@/lib/banco-huella'
import { captureRouteFailure } from '@/lib/observability'
import { numericSignature } from '@/lib/question-dedup'
import { normalizeUnits } from '@/lib/teacher-programs'
import type { ProgramUnit, Question } from '@/lib/types'
import { avisarFalloDeValvula, esFaltaDeMigracion } from '@/lib/valvula-de-migracion'
export { bancoDelProgramaPrendido } from '@/lib/programas-compartidos-banco'
import type { PreguntaDelBanco } from '@/lib/programas-compartidos-banco-elegir'
import { stockActivo } from '@/lib/programas-compartidos-banco-stock'
import { estimateCostUsd } from '@/lib/ai-usage'
import { formatearUsd } from '@/lib/gasto-ia'
import {
  motivoDelRetiro,
  aptaParaElBanco,
  calibracionDeLotes,
  claveDeTema,
  MINIMO_DE_PREGUNTAS_PARA_CALIBRAR,
  type CalibracionDelBanco,
  costosPorTarifa,
  motivoDeNoAptaParaElBanco,
  PREGUNTAS_POR_TEMA_DEL_BANCO,
  temasDelPrograma,
  type CostosDelBanco,
  type EstimacionDelBanco,
  type MotivoDeNoApta,
  type OrigenDeBanco,
  respuestaCorrectaLegible,
  type PreguntaParaAdmin,
  type StockCompletoDeTema,
  type TemaDelBanco,
  type VerificacionDeBanco,
} from '@/lib/programas-compartidos-banco'

/**
 * COM2a · El banco de preguntas por programa compartido: la parte con base (migración 080).
 *
 * LA VÁLVULA: sin la 080 (`tieneLa080`) el banco no existe. Cada función devuelve vacío o `false` y nunca lanza por eso ni por
 * una lectura que falla: la práctica sigue generando como hoy. Quien llama decide además con `MAESTRIA_BANCO_DEL_PROGRAMA`.
 * Nada de acá toca `lib/banco*.ts` (el Banco de la docente): solo se usa `huellaDePregunta`.
 */

let confirmada080 = false
let sinTablasDesde080 = 0
let fallo080 = 0
const RECORDAR_EL_NO_MS080 = 5 * 60 * 1000
const RECORDAR_EL_FALLO_MS080 = 10 * 1000

/** Si la 080 corrió (las tres tablas del banco). Recuerda el sí para siempre y el no unos 5 minutos. Ante un error es «no». */
export async function tieneLa080(ahora: number = Date.now()): Promise<boolean> {
  if (confirmada080) return true
  if (sinTablasDesde080 && ahora - sinTablasDesde080 < RECORDAR_EL_NO_MS080) return false
  if (fallo080 && ahora - fallo080 < RECORDAR_EL_FALLO_MS080) return false
  try {
    const filas = (await sql`
      SELECT to_regclass('banco_programa_preguntas') AS preguntas,
             to_regclass('banco_programa_servidas') AS servidas,
             to_regclass('banco_programa_lotes') AS lotes
    `) as { preguntas: string | null; servidas: string | null; lotes: string | null }[]
    const f = filas[0]
    confirmada080 = Boolean(f?.preguntas && f?.servidas && f?.lotes)
    sinTablasDesde080 = confirmada080 ? 0 : ahora
    fallo080 = 0
    return confirmada080
  } catch (error) {
    avisarFalloDeValvula('tieneLa080', error)
    fallo080 = ahora
    return false
  }
}

/** Para los tests: olvidar lo confirmado. */
export function olvidarLa080(): void {
  confirmada080 = false
  sinTablasDesde080 = 0
  fallo080 = 0
}

/** Una lectura o escritura del banco que falla (la 080 a medias, la base) se trata como «no hay banco»: se avisa y se devuelve `vacio`. */
async function conValvula<T>(operacion: string, vacio: T, hacer: () => Promise<T>): Promise<T> {
  if (!(await tieneLa080())) return vacio
  try {
    return await hacer()
  } catch (error) {
    if (!esFaltaDeMigracion(error)) captureRouteFailure(error, { endpoint: 'lib/programas-compartidos-banco-server', operation: operacion })
    return vacio
  }
}

export interface StockDeTema {
  temaClave: string
  temaNombre: string
  unidadClave: string
  activas: number
}

/**
 * C469 · Las activas que cuentan como stock: el total menos las que dejaron de ser aptas (no se sirven, así que el lote las repone;
 * su estado no cambia). La usan la ruta que arma y la pantalla del admin, para que estimen igual.
 */
function activasAptas(fila: { activas: number; preguntas?: unknown[] | null }): number {
  return Number(fila.activas) - (fila.preguntas ?? []).filter((p) => !aptaParaElBanco(p)).length
}

/** Las preguntas activas por tema de un programa (`activasAptas`). */
export function stockDelPrograma(programaId: number): Promise<StockDeTema[]> {
  return conValvula('stockDelPrograma', [], async () => {
    const filas = (await sql`
      SELECT tema_clave, MIN(tema_nombre) AS tema_nombre, MIN(unidad_clave) AS unidad_clave, COUNT(*)::int AS activas,
             jsonb_agg(pregunta) AS preguntas
      FROM banco_programa_preguntas
      WHERE programa_id = ${programaId} AND estado = 'activa'
      GROUP BY tema_clave
      ORDER BY MIN(unidad_clave), tema_clave
    `) as { tema_clave: string; tema_nombre: string; unidad_clave: string; activas: number; preguntas?: unknown[] }[]
    return filas.map((f) => ({ temaClave: f.tema_clave, temaNombre: f.tema_nombre, unidadClave: f.unidad_clave, activas: activasAptas(f) }))
  })
}

export interface PreguntaDelBancoDelPrograma {
  id: number
  temaClave: string
  temaNombre: string
  tipo: string
  pregunta: Record<string, unknown>
  huella: string
  firmaNumerica: string | null
  verificacion: VerificacionDeBanco
}

/** Los enunciados, salteando una fila cuyo JSON no sea una pregunta (`null`, por ejemplo). */
const enunciadosDe = (filas: readonly PreguntaDelBancoDelPrograma[]) => filas.map((p) => String(p.pregunta?.question ?? '')).filter(Boolean)

/**
 * L13.3 · Los enunciados de TODAS las activas de un tema, también las que ya no son aptas: contra esas firmas deduplica
 * `sumarAlBanco`, así que la generación tiene que conocerlas antes de pagar el verificador.
 */
export async function previasDelTema(programaId: number, temaClave: string): Promise<string[]> {
  return enunciadosDe(await preguntasDelTema(programaId, temaClave, { tambienNoAptas: true }))
}

/**
 * Las preguntas activas de un tema. Al servir se vuelve a pasar `aptaParaElBanco` (barato, sin IA): una pregunta que entró antes
 * de que cambiara una regla deja de salir.
 */
export function preguntasDelTema(programaId: number, temaClave: string, opciones: { tambienNoAptas?: boolean } = {}): Promise<PreguntaDelBancoDelPrograma[]> {
  return conValvula('preguntasDelTema', [], async () => {
    const filas = (await sql`
      SELECT id, tema_clave, tema_nombre, tipo, pregunta, huella, firma_numerica, verificacion
      FROM banco_programa_preguntas
      WHERE programa_id = ${programaId} AND tema_clave = ${temaClave} AND estado = 'activa'
      ORDER BY id
    `) as {
      id: number
      tema_clave: string
      tema_nombre: string
      tipo: string
      pregunta: Record<string, unknown>
      huella: string
      firma_numerica: string | null
      verificacion: VerificacionDeBanco
    }[]
    return filas
      .filter((f) => opciones.tambienNoAptas || aptaParaElBanco(f.pregunta))
      .map((f) => ({
        id: Number(f.id),
        temaClave: f.tema_clave,
        temaNombre: f.tema_nombre,
        tipo: f.tipo,
        pregunta: f.pregunta,
        huella: f.huella,
        firmaNumerica: f.firma_numerica,
        verificacion: f.verificacion,
      }))
  })
}

/**
 * L69-7 · Para servir: las activas y aptas de esos temas, en el orden en que se piden y por id (el mismo que daba pedir tema por
 * tema con `preguntasDelTema`, del que depende la elección). El JSON sale de la memoria cuando ya se leyó (`stockActivo`).
 */
export function stockDeLosTemas(programaId: number, temaClaves: string[]): Promise<PreguntaDelBanco[]> {
  return conValvula('stockDeLosTemas', [], async () => {
    const stock = (await stockActivo(programaId, temaClaves)).filter((p) => aptaParaElBanco(p.pregunta))
    return stock.sort((a, b) => temaClaves.indexOf(a.temaClave) - temaClaves.indexOf(b.temaClave))
  })
}

/** Los ids de las preguntas de este programa que ya le salieron a la persona. */
export function servidasDe(userId: string, programaId: number): Promise<number[]> {
  return conValvula('servidasDe', [], async () => {
    const filas = (await sql`
      SELECT s.pregunta_id
      FROM banco_programa_servidas s
      JOIN banco_programa_preguntas p ON p.id = s.pregunta_id
      WHERE s.user_id = ${userId} AND p.programa_id = ${programaId}
    `) as { pregunta_id: number }[]
    return filas.map((f) => Number(f.pregunta_id))
  })
}

/** Anota lo que le salió a la persona. Idempotente. Devuelve cuántas filas nuevas. */
export function marcarServidas(userId: string, ids: number[]): Promise<number> {
  const limpias = [...new Set(ids.filter((i) => Number.isInteger(i) && i > 0))]
  if (limpias.length === 0) return Promise.resolve(0)
  return conValvula('marcarServidas', 0, async () => {
    const filas = (await sql`
      INSERT INTO banco_programa_servidas (user_id, pregunta_id)
      SELECT ${userId}, id FROM unnest(${limpias}::int[]) AS id
      ON CONFLICT (user_id, pregunta_id) DO NOTHING
      RETURNING pregunta_id
    `) as unknown[]
    return filas.length
  })
}

export interface PreguntaParaSumar {
  unidadNombre: string
  temaNombre: string
  /** La pregunta como sale del generador, ya verificada. */
  pregunta: Record<string, unknown>
  verificacion: VerificacionDeBanco
  modelo: string
}

export interface ResultadoDeSumar {
  /** Filas nuevas. */
  nuevas: number
  /** Ya estaban (misma huella). */
  repetidas: number
  /** La misma firma numérica en el mismo tema. */
  parecidas: number
  /** No pasan `aptaParaElBanco`, por motivo. */
  noAptas: Partial<Record<MotivoDeNoApta | 'sin-tema' | 'sin-verificar', number>>
  /** L13.3: de las que no entraron, las que venían con veredicto «ok». Sin el dato (no hubo escritura), ausente. */
  verificadasSinEntrar?: number
}

const sumarVacio = (): ResultadoDeSumar => ({ nuevas: 0, repetidas: 0, parecidas: 0, noAptas: {} })

/**
 * Suma preguntas verificadas al banco de un programa. Idempotente por huella (`UNIQUE (programa_id, huella)`), y antes de
 * insertar aplica la dedup del tema: la misma firma numérica que una activa del mismo tema no entra. Sin la 080, no hace nada.
 * Nunca entra una sin verificar, una sin tema o una que no pasa `aptaParaElBanco`.
 */
export function sumarAlBanco(programaId: number, preguntas: PreguntaParaSumar[], origen: OrigenDeBanco): Promise<ResultadoDeSumar> {
  return conValvula('sumarAlBanco', sumarVacio(), async () => {
    const resultado = sumarVacio()
    const contar = (motivo: keyof ResultadoDeSumar['noAptas']) => {
      resultado.noAptas[motivo] = (resultado.noAptas[motivo] ?? 0) + 1
    }

    const candidatas: { p: PreguntaParaSumar; unidadClave: string; temaClave: string; huella: string; firma: string | null }[] = []
    for (const p of preguntas) {
      const temaClave = claveDeTema(p.temaNombre)
      const unidadClave = claveDeTema(p.unidadNombre)
      if (!temaClave || !unidadClave) {
        contar('sin-tema')
        continue
      }
      if (p.verificacion !== 'ok' && p.verificacion !== 'no_aplica') {
        contar('sin-verificar')
        continue
      }
      const motivo = motivoDeNoAptaParaElBanco(p.pregunta)
      if (motivo) {
        contar(motivo)
        continue
      }
      candidatas.push({
        p,
        unidadClave,
        temaClave,
        huella: huellaDePregunta(p.pregunta),
        firma: numericSignature({ question: String(p.pregunta.question ?? ''), topic: temaClave }),
      })
    }
    const verificadas = preguntas.filter((p) => p.verificacion === 'ok').length
    resultado.verificadasSinEntrar = verificadas
    if (candidatas.length === 0) return resultado

    // Las firmas que ya tiene cada tema activo (una sola lectura).
    const temas = [...new Set(candidatas.map((c) => c.temaClave))]
    const existentes = (await sql`
      SELECT tema_clave, firma_numerica FROM banco_programa_preguntas
      WHERE programa_id = ${programaId} AND tema_clave = ANY(${temas}::text[]) AND estado = 'activa' AND firma_numerica IS NOT NULL
    `) as { tema_clave: string; firma_numerica: string }[]
    const firmasPorTema = new Map<string, Set<string>>(temas.map((t) => [t, new Set<string>()]))
    for (const f of existentes) firmasPorTema.get(f.tema_clave)?.add(f.firma_numerica)

    // La dedup del tema, también dentro de la misma tanda: la primera de cada firma entra y las parecidas no.
    const paraInsertar = candidatas.filter((c) => {
      const firmas = firmasPorTema.get(c.temaClave) as Set<string>
      if (c.firma && firmas.has(c.firma)) {
        resultado.parecidas++
        return false
      }
      if (c.firma) firmas.add(c.firma)
      return true
    })
    if (paraInsertar.length === 0) return resultado

    // Una sola escritura. `ON CONFLICT (programa_id, huella) DO NOTHING` descarta las que ya estaban, y las repetidas de la tanda.
    const filas = (await sql`
      INSERT INTO banco_programa_preguntas
        (programa_id, unidad_clave, tema_clave, tema_nombre, tipo, pregunta, huella, firma_numerica, verificacion, origen, modelo)
      SELECT ${programaId}, x.unidad_clave, x.tema_clave, x.tema_nombre, x.tipo, x.pregunta::jsonb, x.huella, NULLIF(x.firma, ''), x.verificacion, ${origen}, x.modelo
      FROM unnest(
        ${paraInsertar.map((c) => c.unidadClave)}::text[], ${paraInsertar.map((c) => c.temaClave)}::text[], ${paraInsertar.map((c) => c.p.temaNombre)}::text[],
        ${paraInsertar.map((c) => String(c.p.pregunta.type))}::text[], ${paraInsertar.map((c) => JSON.stringify(c.p.pregunta))}::text[],
        ${paraInsertar.map((c) => c.huella)}::text[], ${paraInsertar.map((c) => c.firma ?? '')}::text[], ${paraInsertar.map((c) => c.p.verificacion)}::text[],
        ${paraInsertar.map((c) => c.p.modelo)}::text[]
      ) AS x(unidad_clave, tema_clave, tema_nombre, tipo, pregunta, huella, firma, verificacion, modelo)
      ON CONFLICT (programa_id, huella) DO NOTHING
      RETURNING id, verificacion
    `) as { verificacion?: string }[]
    resultado.nuevas = filas.length
    resultado.verificadasSinEntrar = verificadas - filas.filter((f) => f.verificacion === 'ok').length
    resultado.repetidas = paraInsertar.length - filas.length
    return resultado
  })
}

/**
 * Retira una pregunta del banco (deja de servirse, no se borra). Devuelve si la retiró.
 * Con `programaId` solo retira si la pregunta es de ese programa (la ruta del admin siempre lo pasa).
 */
export function retirar(id: number, motivo: string, programaId?: number): Promise<boolean> {
  return conValvula('retirar', false, async () => {
    const filas = (await sql`
      UPDATE banco_programa_preguntas
      SET estado = 'retirada', retirada_motivo = ${String(motivo).slice(0, 500)}
      WHERE id = ${id} AND estado = 'activa' AND (${programaId ?? null}::int IS NULL OR programa_id = ${programaId ?? null}::int)
      RETURNING id
    `) as unknown[]
    return filas.length > 0
  })
}

/**
 * L12.2 · Retira varias de una vez (una sola sentencia): solo las activas de ESE programa. Devuelve cuántas cambió (repetirlo da 0),
 * o `null` si no se pudo (sin la 080 o la consulta falló): quien llama no puede confundir eso con «no había nada que retirar».
 */
export function retirarVarias(ids: number[], motivo: string, programaId: number): Promise<number | null> {
  return conValvula<number | null>('retirarVarias', null, async () => {
    const filas = (await sql`
      UPDATE banco_programa_preguntas
      SET estado = 'retirada', retirada_motivo = ${String(motivo).slice(0, 500)}
      WHERE id = ANY(${ids}::int[]) AND estado = 'activa' AND programa_id = ${programaId}
      RETURNING id
    `) as unknown[]
    return filas.length
  })
}

/**
 * COM9d · Vuelve a servir una pregunta retirada. Solo si es de ese programa y estaba retirada. Devuelve si la reactivó.
 * Sin la 080 (válvula) no hace nada.
 */
export function reactivar(id: number, programaId: number): Promise<boolean> {
  return conValvula('reactivar', false, async () => {
    const filas = (await sql`
      UPDATE banco_programa_preguntas
      SET estado = 'activa', retirada_motivo = NULL
      WHERE id = ${id} AND estado = 'retirada' AND programa_id = ${programaId}
      RETURNING id
    `) as unknown[]
    return filas.length > 0
  })
}

// ─── COM2g · Lo que lee la pantalla del admin ────────────────────────────────────────────────────────────────────

/** Las activas y las retiradas por tema (un tema que solo tiene retiradas también sale). */
export function stockCompletoDelPrograma(programaId: number): Promise<StockCompletoDeTema[]> {
  return conValvula('stockCompletoDelPrograma', [], async () => {
    const filas = (await sql`
      SELECT tema_clave, MIN(tema_nombre) AS tema_nombre, MIN(unidad_clave) AS unidad_clave,
             COUNT(*) FILTER (WHERE estado = 'activa')::int AS activas,
             COUNT(*) FILTER (WHERE estado = 'retirada')::int AS retiradas,
             jsonb_agg(pregunta) FILTER (WHERE estado = 'activa') AS preguntas
      FROM banco_programa_preguntas
      WHERE programa_id = ${programaId}
      GROUP BY tema_clave
      ORDER BY MIN(unidad_clave), tema_clave
    `) as { tema_clave: string; tema_nombre: string; unidad_clave: string; activas: number; retiradas: number; preguntas?: unknown[] | null }[]
    return filas.map((f) => ({ temaClave: f.tema_clave, temaNombre: f.tema_nombre, unidadClave: f.unidad_clave, activas: activasAptas(f), retiradas: Number(f.retiradas) }))
  })
}

/** Cuántas preguntas por tema lista «Retirar» (las primeras por id): un tema lleno no vuelve pesada la página. */
export const LIMITE_DE_PREGUNTAS_POR_TEMA_PARA_ADMIN = 50

/** Las preguntas activas del programa para la lista de «Retirar» (hasta `LIMITE_DE_PREGUNTAS_POR_TEMA_PARA_ADMIN` por tema). L12.2: trae la pregunta entera (con clave y explicación): solo la lee el admin. */
export function preguntasActivasDelPrograma(programaId: number): Promise<PreguntaParaAdmin[]> {
  return conValvula('preguntasActivasDelPrograma', [], async () => {
    const filas = (await sql`
      SELECT id, tema_clave, tipo, pregunta, huella
      FROM (
        SELECT id, tema_clave, tipo, pregunta, huella,
               ROW_NUMBER() OVER (PARTITION BY tema_clave ORDER BY id) AS posicion
        FROM banco_programa_preguntas
        WHERE programa_id = ${programaId} AND estado = 'activa'
      ) AS p
      WHERE posicion <= ${LIMITE_DE_PREGUNTAS_POR_TEMA_PARA_ADMIN}
      ORDER BY tema_clave, id
    `) as { id: number; tema_clave: string; tipo: string; pregunta: Record<string, unknown>; huella: string }[]
    return filas.map(paraAdmin)
  })
}

/** Tope total de la lista de retiradas (LS443), por encima de lo que junta el tope por tema. */
const LIMITE_DE_RETIRADAS_PARA_ADMIN = 5000

function paraAdmin(f: { id: number; tema_clave: string; tipo: string; pregunta: Record<string, unknown>; huella: string }): PreguntaParaAdmin {
  return { id: Number(f.id), temaClave: f.tema_clave, tipo: f.tipo, texto: String(f.pregunta?.question ?? ''), huella: f.huella, respuesta: respuestaCorrectaLegible(f.pregunta), completa: f.pregunta as unknown as Question }
}

/** COM9d · Las retiradas del programa (hasta `LIMITE_DE_PREGUNTAS_POR_TEMA_PARA_ADMIN` por tema), para poder reactivarlas. */
export function preguntasRetiradasDelPrograma(programaId: number): Promise<PreguntaParaAdmin[]> {
  return conValvula('preguntasRetiradasDelPrograma', [], async () => {
    const filas = (await sql`
      SELECT id, tema_clave, tipo, pregunta, huella, retirada_motivo
      FROM (
        SELECT id, tema_clave, tipo, pregunta, huella, retirada_motivo,
               ROW_NUMBER() OVER (PARTITION BY tema_clave ORDER BY id) AS posicion
        FROM banco_programa_preguntas
        WHERE programa_id = ${programaId} AND estado = 'retirada'
      ) AS p
      WHERE posicion <= ${LIMITE_DE_PREGUNTAS_POR_TEMA_PARA_ADMIN}
      ORDER BY tema_clave, id
      LIMIT ${LIMITE_DE_RETIRADAS_PARA_ADMIN}
    `) as { id: number; tema_clave: string; tipo: string; pregunta: Record<string, unknown>; huella: string; retirada_motivo: string | null }[]
    return filas.map((f) => ({ ...paraAdmin(f), motivo: motivoDelRetiro(f.retirada_motivo) }))
  })
}

/** El instituto del programa (074), o `null` si no tiene o la columna no existe. */
export async function institucionDelPrograma(programaId: number): Promise<number | null> {
  try {
    const filas = (await sql`SELECT institucion_id FROM programas_compartidos WHERE id = ${programaId}`) as { institucion_id: number | null }[]
    const v = filas[0]?.institucion_id
    return v == null ? null : Number(v)
  } catch {
    return null
  }
}

/** El tope de gasto de un lote del botón del admin (USD). Sin la variable, o con algo que no es un número mayor que 0: `null`, y no hay botón. */
export function topeDelLote(env: Record<string, string | undefined> = process.env): number | null {
  const crudo = env.MAESTRIA_BANCO_TOPE_USD_POR_LOTE
  if (crudo == null || crudo.trim() === '') return null
  const n = Number(crudo)
  return Number.isFinite(n) && n > 0 ? n : null
}

/** Un lote `corriendo` más nuevo que esto todavía puede estar andando: no se rescata. */
export const MINUTOS_PARA_RESCATAR_UN_LOTE = 15

/**
 * Pasa a `fallido` los lotes de ESTE programa que siguen `corriendo` hace más de `MINUTOS_PARA_RESCATAR_UN_LOTE`
 * (se cortó el proceso sin cerrarlos): el índice único de la 080 los dejaría el programa en 409 para siempre. Devuelve cuántos.
 */
export function rescatarLotesColgados(programaId: number): Promise<number> {
  return conValvula('rescatarLotesColgados', 0, async () => {
    const filas = (await sql`
      UPDATE banco_programa_lotes
      SET estado = 'fallido', terminado_el = NOW()
      WHERE programa_id = ${programaId} AND estado = 'corriendo' AND empezado_el < NOW() - make_interval(mins => ${MINUTOS_PARA_RESCATAR_UN_LOTE})
      RETURNING id
    `) as unknown[]
    return filas.length
  })
}

export interface UltimoLote {
  /** `claveDeTema` del nombre de la unidad; `null` si el lote fue del programa entero. */
  unidadClave: string | null
  /** `corriendo` solo si todavía puede estar andando; un `corriendo` viejo se lee como `fallido` (lo que haría el rescate). */
  estado: 'corriendo' | EstadoDelLote
  gastadoUsd: number
  preguntasNuevas: number
  empezadoEl: string
  terminadoEl: string | null
}

/**
 * L9-1 · El último lote de cada unidad. Un lote que se rescató (o sigue abierto) tiene `gastado_usd = 0` aunque haya gastado: en
 * ese caso se suma `ai_usage_log` de quien lo pidió, desde que empezó hasta que se cerró, con dos límites: los minutos del rescate
 * (el rescate puede llegar horas después) y el siguiente lote de la misma persona que haya empezado con éste ya muerto (la ruta
 * corta a los 300 s). `pedido_por` se usa solo para ese cruce: no sale de la consulta.
 */
export function ultimosLotesDelPrograma(programaId: number): Promise<UltimoLote[]> {
  return conValvula('ultimosLotesDelPrograma', [], async () => {
    const filas = (await sql`
      SELECT u.unidad_clave, u.estado, u.preguntas_nuevas, u.empezado_el, u.terminado_el,
             (u.estado = 'corriendo' AND u.empezado_el >= NOW() - make_interval(mins => ${MINUTOS_PARA_RESCATAR_UN_LOTE})) AS vigente,
             (CASE WHEN u.estado IN ('corriendo', 'fallido') AND u.gastado_usd = 0 THEN (
                SELECT COALESCE(SUM(a.estimated_cost_usd), 0)
                FROM ai_usage_log a
                WHERE a.endpoint = 'banco_programa' AND a.user_id = u.pedido_por
                  AND a.created_at >= u.empezado_el
                  AND a.created_at <= LEAST(
                    u.terminado_el,
                    u.empezado_el + make_interval(mins => ${MINUTOS_PARA_RESCATAR_UN_LOTE}),
                    (SELECT MIN(n.empezado_el) FROM banco_programa_lotes n WHERE n.pedido_por = u.pedido_por AND n.empezado_el >= u.empezado_el + make_interval(secs => 300))
                  )
              ) ELSE u.gastado_usd END)::float8 AS gastado
      FROM (
        SELECT DISTINCT ON (unidad_clave) unidad_clave, estado, pedido_por, gastado_usd, preguntas_nuevas, empezado_el, terminado_el
        FROM banco_programa_lotes
        WHERE programa_id = ${programaId}
        ORDER BY unidad_clave, empezado_el DESC, id DESC
      ) AS u
    `) as { unidad_clave: string | null; estado: UltimoLote['estado']; preguntas_nuevas: number; empezado_el: string | Date; terminado_el: string | Date | null; vigente: boolean; gastado: number }[]
    return filas.map((f) => ({
      unidadClave: f.unidad_clave,
      estado: f.estado === 'corriendo' && !f.vigente ? 'fallido' : f.estado,
      gastadoUsd: Number(f.gastado),
      preguntasNuevas: Number(f.preguntas_nuevas),
      empezadoEl: new Date(f.empezado_el).toISOString(),
      terminadoEl: f.terminado_el ? new Date(f.terminado_el).toISOString() : null,
    }))
  })
}

/** Cuántos lotes se miran para calibrar el estimado. */
const LOTES_PARA_CALIBRAR = 20

/**
 * L12.1 · La calibración con los últimos lotes cerrados: primero los de este programa. `null` sin lotes o sin la 080.
 * Solo los del modelo de generación actual: el lote no guarda el modelo, pero sí cada pregunta que entró mientras corría
 * (uno solo por programa a la vez, así que la ventana no se cruza con otro lote).
 */
export function calibracionDelBanco(programaId: number, modeloDeGeneracion: string): Promise<CalibracionDelBanco | null> {
  return conValvula<CalibracionDelBanco | null>('calibracionDelBanco', null, async () => {
    const filas = (await sql`
      SELECT l.programa_id, l.gastado_usd::float8 AS gastado, l.preguntas_nuevas
      FROM banco_programa_lotes l
      WHERE l.estado IN ('terminado', 'cortado') AND l.gastado_usd > 0 AND l.preguntas_nuevas >= ${MINIMO_DE_PREGUNTAS_PARA_CALIBRAR}
        AND EXISTS (
          SELECT 1 FROM banco_programa_preguntas p
          WHERE p.programa_id = l.programa_id AND p.origen = 'lote' AND p.creada_el BETWEEN l.empezado_el AND l.terminado_el AND p.modelo = ${modeloDeGeneracion}
        )
        AND NOT EXISTS (
          SELECT 1 FROM banco_programa_preguntas p
          WHERE p.programa_id = l.programa_id AND p.origen = 'lote' AND p.creada_el BETWEEN l.empezado_el AND l.terminado_el AND p.modelo <> ${modeloDeGeneracion}
        )
      ORDER BY (l.programa_id = ${programaId}) DESC, l.empezado_el DESC
      LIMIT ${LOTES_PARA_CALIBRAR}
    `) as { programa_id: number; gastado: number; preguntas_nuevas: number }[]
    return calibracionDeLotes(filas.map((f) => ({ programaId: Number(f.programa_id), gastadoUsd: Number(f.gastado), preguntasNuevas: Number(f.preguntas_nuevas) })), programaId)
  })
}

/**
 * Los costos medidos (CX4, una lectura de solo lectura) o, sin filas, los de la tarifa marcados «sin medir».
 * L9-2: el costo por llamada sale solo de las filas de los modelos DEL LOTE; si a la generación o al verificador les falta, va la tarifa.
 * L12.1: con `programaId`, suman la calibración de los lotes ya corridos.
 */
export async function costosDelBanco(modelos: { generacion: string; verificador: string }, programaId?: number): Promise<CostosDelBanco> {
  const base = await costosPorLlamada(modelos)
  if (programaId === undefined) return base
  // Sin lotes de este modelo el estimado del lote es el modelo sin calibrar: se dice «sin medir».
  const calibracion = await calibracionDelBanco(programaId, modelos.generacion)
  return calibracion ? { ...base, calibracion } : { ...base, sinMedir: true }
}

async function costosPorLlamada(modelos: { generacion: string; verificador: string }): Promise<CostosDelBanco> {
  const { CONSULTA_DE_COSTOS, costosDeFilas, ENDPOINT_DE_CUESTIONARIOS, ENDPOINT_DE_GENERACION, ENDPOINT_DEL_VERIFICADOR } = await import('@/lib/capacidad-del-piloto')
  try {
    const filas = (await sql.query(CONSULTA_DE_COSTOS, [90])) as Parameters<typeof costosDeFilas>[0]
    const delLote = filas.filter((f) => f.model === (f.endpoint === ENDPOINT_DEL_VERIFICADOR ? modelos.verificador : modelos.generacion))
    const medidos = delLote.some((f) => f.endpoint === ENDPOINT_DEL_VERIFICADOR) ? costosDeFilas(delLote) : null
    if (medidos) {
      // El precio por llamada es el del modelo del lote; cuántas verificaciones van por generación no depende del modelo y sale de
      // todas las filas (con las filtradas, tras cambiar un solo modelo se dividirían períodos distintos). Hay generaciones: si no, `medidos` es null.
      const llamadas = (...endpoints: string[]) => filas.filter((f) => endpoints.includes(f.endpoint)).reduce((s, f) => s + f.llamadas, 0)
      return { ...medidos, verificacionesPorGeneracion: llamadas(ENDPOINT_DEL_VERIFICADOR) / llamadas(ENDPOINT_DE_GENERACION, ENDPOINT_DE_CUESTIONARIOS) }
    }
  } catch {
    // Sin lectura se cae a la tarifa: el estimado queda «sin medir».
  }
  return costosPorTarifa(estimateCostUsd, modelos.generacion, modelos.verificador)
}

// ─── COM2c / COM2g · Armar un lote (el script y la ruta del admin comparten esto) ───────────────────────────────

/** Los temas del programa, o solo los de la unidad `unidad` (desde 1, en el orden del temario). */
export function seleccionarTemas(temario: unknown, unidad: number | null): TemaDelBanco[] {
  const temas = temasDelPrograma(temario)
  if (unidad === null) return temas
  const unidades = [...new Set(temas.map((t) => t.unidadClave))]
  const clave = unidades[unidad - 1]
  if (!clave) throw new Error(`El programa tiene ${unidades.length} unidad(es): la unidad ${unidad} no existe.`)
  return temas.filter((t) => t.unidadClave === clave)
}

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

/**
 * COM2i · Por qué se descartó lo descartado. La suma de los casilleros es exactamente `descartadas`; lo que no se puede
 * atribuir va a `otros` (nunca se inventa un motivo).
 */
export interface DesgloseDeDescartes {
  /** La clave no pasó el verificador (ni la rehecha), o no hubo veredicto por una causa que no es el plazo. */
  verificador: number
  /** L13.3: el verificador venció su plazo. */
  vencido: number
  /** Repetida contra lo ya visto, re-vestida (misma firma numérica) o misma plantilla. */
  dedup: number
  /** BW0: la consigna pide algo que no está (subrayado, imagen, texto ausente). */
  bw0: number
  tipoNoPedido: number
  /** L13.3: no cumple las reglas del banco (`motivoDeNoAptaParaElBanco`, o la explicación nombra una letra). */
  reglas: number
  /** No entró al banco por repetida (misma huella) o parecida (misma firma numérica) contra lo que ya había. */
  yaEnElBanco: number
  /** L13.3: llegó con el cupo lleno, o quedó de reserva y no hizo falta. */
  sobrante: number
  otros: number
}

export const MOTIVOS_DEL_DESGLOSE = ['verificador', 'vencido', 'dedup', 'bw0', 'tipoNoPedido', 'reglas', 'yaEnElBanco', 'sobrante', 'otros'] as const

export function desgloseVacio(): DesgloseDeDescartes {
  return { verificador: 0, vencido: 0, dedup: 0, bw0: 0, tipoNoPedido: 0, reglas: 0, yaEnElBanco: 0, sobrante: 0, otros: 0 }
}

export function sumarDesgloses(a: DesgloseDeDescartes, b: DesgloseDeDescartes): DesgloseDeDescartes {
  const r = desgloseVacio()
  for (const k of MOTIVOS_DEL_DESGLOSE) r[k] = a[k] + b[k]
  return r
}

export function totalDelDesglose(d: DesgloseDeDescartes): number {
  return MOTIVOS_DEL_DESGLOSE.reduce((t, k) => t + d[k], 0)
}

/** A qué casillero va un motivo de descarte del generador (`MotivoDeDescarte`). Lo desconocido va a `otros`. */
export function casilleroDelMotivo(motivo: string): keyof DesgloseDeDescartes {
  if (motivo === 'clave_dudosa' || motivo === 'sin-veredicto') return 'verificador'
  if (motivo === 'vencida') return 'vencido'
  if (motivo === 'repetida' || motivo === 'plantilla_repetida' || motivo === 'parecida-a-previa') return 'dedup'
  if (motivo.startsWith('no-apta:')) return 'reglas'
  if (motivo === 'sobrante') return 'sobrante'
  if (motivo === 'consigna-sin-formato') return 'bw0'
  if (motivo === 'tipo-no-pedido') return 'tipoNoPedido'
  return 'otros'
}

/** «4 descartadas (verificador 2, dedup 1, BW0 1)»: solo los motivos con algo. */
export function textoDelDesglose(d: DesgloseDeDescartes): string {
  const nombres: Record<keyof DesgloseDeDescartes, string> = { verificador: 'verificador', vencido: 'vencidas', dedup: 'dedup', bw0: 'BW0', tipoNoPedido: 'tipo no pedido', reglas: 'reglas', yaEnElBanco: 'ya en el banco', sobrante: 'sobrantes', otros: 'otros' }
  const partes = MOTIVOS_DEL_DESGLOSE.filter((k) => d[k] > 0).map((k) => `${nombres[k]} ${d[k]}`)
  const total = totalDelDesglose(d)
  return partes.length ? `${total} descartadas (${partes.join(', ')})` : `${total} descartadas`
}

export interface ResultadoDelScript {
  estado: EstadoDelLote
  gastadoUsd: number
  preguntasNuevas: number
  descartadas: number
  /** COM2i: `descartadas` por motivo (la suma da `descartadas`). */
  desglose: DesgloseDeDescartes
  /** L13.3: de las descartadas, las que el verificador ya había juzgado («ok» o «mal») antes de tirarlas. */
  despuesDeVerificar: number
  estimacion: EstimacionDelBanco
}

/** Lo que da generar un tema. `desglose` es opcional: sin él, todo lo descartado se cuenta en `otros`. */
export interface ResultadoDeGenerarTema {
  preguntas: PreguntaParaSumar[]
  descartadas: number
  desglose?: DesgloseDeDescartes
  /** L13.3: cuántas de las descartadas ya tenían veredicto del verificador. */
  despuesDeVerificar?: number
}

/** Todo lo de afuera que necesita armar un lote: la base, la IA y el precio. Los tests lo dan simulado. */
export interface DepsDelLote {
  modeloPara(uso: 'generar_cuestionario' | 'verificar_pregunta'): { proveedor: 'google' | 'anthropic'; id: string }
  stockDeTema(programaId: number, temaClave: string): Promise<{ activas: number; previas: string[]; salteadas?: number }>
  abrirLote(lote: { programaId: number; unidadClave: string | null; pedidoPor: string; estimadoUsd: number; topeUsd: number }): Promise<number>
  cerrarLote(id: number, cierre: { estado: EstadoDelLote; gastadoUsd: number; preguntasNuevas: number; descartadas: number }): Promise<void>
  sumar(programaId: number, preguntas: PreguntaParaSumar[], origen: 'lote'): Promise<ResultadoDeSumar>
  generarTema(args: { programa: ProgramaDelLote; tema: TemaDelBanco; cantidad: number; previas: string[]; ctx: ContextoDelLote }): Promise<ResultadoDeGenerarTema>
  precio(modelo: string, entrada: number, salida: number): number
  anotarUso(fila: FilaDeUso): Promise<void>
  log(mensaje: string): void
  /** Engancha lo que hay que hacer al recibir SIGINT/SIGTERM (el script). Devuelve cómo soltarlo. La ruta no lo usa. */
  alInterrumpir?(alRecibir: () => void): () => void
}

const dolar = (n: number) => formatearUsd(n, 4)

/**
 * C266 · Un lote: tema por tema, hasta el tope de gasto o hasta el plazo (`plazoMs`, opcional). Si se corta por cualquiera de los
 * dos, queda `cortado` con lo que ya entró, que está verificado.
 */
export async function armarLote(
  entrada: { programa: ProgramaDelLote; temas: TemaDelBanco[]; unidad: number; maxUsd: number; usuario: string; estimacion: EstimacionDelBanco; plazoMs?: number },
  d: DepsDelLote,
): Promise<ResultadoDelScript> {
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
  const soltar =
    d.alInterrumpir?.(() => {
      if (!controlador.signal.aborted) {
        d.log('\nInterrumpido: se corta y se cierra el lote como «cortado».')
        controlador.abort()
      }
    }) ?? (() => {})
  let id: number | null = null
  let temporizador: ReturnType<typeof setTimeout> | null = null
  let nuevas = 0
  let descartadas = 0
  let desglose = desgloseVacio()
  let despuesDeVerificar = 0
  try {
    // Dentro del try: si abrir el lote falla (409 por el índice único), igual se sueltan los manejadores de señal.
    id = await d.abrirLote({ programaId: programa.id, unidadClave, pedidoPor: usuario, estimadoUsd: estimacion.p90Usd, topeUsd: maxUsd })
    if (entrada.plazoMs && entrada.plazoMs > 0) {
      temporizador = setTimeout(() => {
        if (!controlador.signal.aborted) {
          d.log('Se acabó el plazo del lote: se corta.')
          controlador.abort()
        }
      }, entrada.plazoMs)
    }
    for (const tema of temas) {
      if (controlador.signal.aborted) break
      const { activas, previas, salteadas } = await d.stockDeTema(programa.id, tema.temaClave)
      if (salteadas) d.log(`  ${tema.temaNombre}: ${salteadas} del banco sin forma de pregunta, se saltean.`)
      const cantidad = PREGUNTAS_POR_TEMA_DEL_BANCO - activas
      if (cantidad <= 0) {
        d.log(`  ${tema.temaNombre}: ya tiene ${activas}, se saltea.`)
        continue
      }
      const r = await d.generarTema({ programa, tema, cantidad, previas, ctx })
      const sumado = r.preguntas.length ? await d.sumar(programa.id, r.preguntas, 'lote') : null
      const entraron = sumado?.nuevas ?? 0
      nuevas += entraron
      const sinEntrar = r.preguntas.length - entraron
      // Lo que el generador atribuyó (o, si no trae desglose, todo a `otros`) + lo que no entró al banco.
      const delTema = r.desglose ? { ...r.desglose } : { ...desgloseVacio(), otros: r.descartadas }
      const repetidasEnBanco = Math.min(sinEntrar, (sumado?.repetidas ?? 0) + (sumado?.parecidas ?? 0))
      delTema.yaEnElBanco += repetidasEnBanco
      // L13.3: lo que `sumarAlBanco` dio por no apta va a `reglas`.
      const noAptas = Math.min(sinEntrar - repetidasEnBanco, Object.values(sumado?.noAptas ?? {}).reduce((t, n) => t + (n ?? 0), 0))
      delTema.reglas += noAptas
      delTema.otros += sinEntrar - repetidasEnBanco - noAptas
      const verificadasQueNoEntraron = sumado?.verificadasSinEntrar ?? Math.min(sinEntrar, r.preguntas.filter((p) => p.verificacion === 'ok').length)
      despuesDeVerificar += (r.despuesDeVerificar ?? 0) + verificadasQueNoEntraron
      // Si el generador informó un desglose que no suma lo suyo, la diferencia es `otros`: la suma siempre da el total.
      delTema.otros += Math.max(0, r.descartadas - (r.desglose ? totalDelDesglose(r.desglose) : r.descartadas))
      const totalDelTema = r.descartadas + sinEntrar
      descartadas += totalDelTema
      desglose = sumarDesgloses(desglose, delTema)
      d.log(`  ${tema.temaNombre}: ${entraron} nuevas, ${textoDelDesglose(delTema)}. Gastado: ${dolar(gastado)}.`)
    }
    await Promise.all(anotaciones)
    const estado: EstadoDelLote = controlador.signal.aborted ? 'cortado' : 'terminado'
    await d.cerrarLote(id, { estado, gastadoUsd: gastado, preguntasNuevas: nuevas, descartadas })
    return { estado, gastadoUsd: gastado, preguntasNuevas: nuevas, descartadas, desglose, despuesDeVerificar, estimacion }
  } catch (error) {
    await Promise.allSettled(anotaciones)
    if (id !== null) await d.cerrarLote(id, { estado: 'fallido', gastadoUsd: gastado, preguntasNuevas: nuevas, descartadas }).catch(() => {})
    throw error
  } finally {
    if (temporizador) clearTimeout(temporizador)
    soltar()
  }
}

/** La explicación señala una opción por su letra: en opción múltiple las opciones se barajan y la letra queda mal. */
const LETRA_DE_OPCION = [
  // «la opción C», salvo que la letra sea parte de otra cosa («la opción A o la B», «A mayor que», «A ∪ B»)
  /(?:^|[^\p{L}])[Ll]a\s+opci[oó]n\s+[A-D](?![\p{L}\p{N}_-])(?!\s*(?:[=+*/·^∪∩⊂]|\\cup|\\subset|(?:y|o|mayor|menor|representa)(?!\p{L})))/u,
  // «la respuesta correcta es la B.», «la opción correcta es A:»
  /(?:^|[^\p{L}])[Ll]a\s+(?:respuesta|opci[oó]n)\s+correcta\s+es\s+(?:la\s+)?[«"']?[A-D][»"']?(?=\s*(?:[.,:]|$))/u,
  // «La B es la correcta»
  /(?:^|[^\p{L}])[Ll]a\s+[A-D]\s+es\s+la\s+correcta(?!\p{L})/u,
]

/** Ante la duda no marca: «(C)», «inciso a)» o «la letra D» suelen ser del contenido, y un descarte de más también se paga. */
export function nombraUnaLetra(explicacion: unknown): boolean {
  return typeof explicacion === 'string' && LETRA_DE_OPCION.some((patron) => patron.test(explicacion))
}

/** L13.3 · Lo que el banco descarta antes de pagar el verificador. */
function noAptaAntesDeVerificar(pregunta: Record<string, unknown>): string | null {
  const motivo = motivoDeNoAptaParaElBanco(pregunta)
  if (motivo) return motivo
  return pregunta.type === 'multiple_choice' && nombraUnaLetra(pregunta.explanation) ? 'letra-en-explicacion' : null
}

/**
 * La generación de verdad de UN tema: `generateQuiz` con el verificador en `soloVerificadas`. Junta cada pregunta apenas sale
 * (así, si el tope corta, lo ya verificado igual se conserva) y cobra cada llamada al contexto del lote.
 */
export async function generarTemaConIA(args: { programa: ProgramaDelLote; tema: TemaDelBanco; cantidad: number; previas: string[]; ctx: ContextoDelLote }): Promise<ResultadoDeGenerarTema> {
  const { programa, tema, cantidad, previas, ctx } = args
  const { generateQuiz } = await import('@/lib/quiz-generation')
  const { esVerificable } = await import('@/lib/verificar-pregunta')
  const estados = new Map<string, { estado: string; causa?: string | null }>()
  /** Las que el verificador juzgó («ok» o «mal»): es el mismo objeto que después llega al observador. */
  const conVeredicto = new WeakSet<object>()
  let despuesDeVerificar = 0
  const preguntas: PreguntaParaSumar[] = []
  let descartadas = 0
  const desglose = desgloseVacio()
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
        // L9-5: la invitada del portal genera con este mismo grado (el año) y sin carrera. Ver lib/programas-compartidos-banco-paridad.test.ts.
        grado: programa.anio ? String(programa.anio) : undefined,
        carrera: programa.carrera,
        difficulty: 'intermedio',
        explicitQuestionTypes: [],
      },
      (usage) => {
        ctx.cobrar({ uso: 'generar_cuestionario', modelo: ctx.modeloDeGeneracion, entrada: usage?.inputTokens ?? 0, salida: usage?.outputTokens ?? 0, ok: true })
      },
      {
        descarte: (pregunta, motivo) => {
          if (conVeredicto.has(pregunta)) despuesDeVerificar++
          descartadas++
          desglose[casilleroDelMotivo(motivo)]++
        },
      },
      {
        signal: ctx.señal,
        // L13.3: lo que el banco no va a aceptar no se paga; la docente no pasa por acá.
        descartarAntesDeVerificar: noAptaAntesDeVerificar,
        firmasDeLasPrevias: true,
        verificador: {
          soloVerificadas: true,
          // L31: las cortas también pasan por el verificador, y «depende» frena un verdadero/falso.
          paraElBanco: true,
          alUso: ({ ok, usage }) => {
            ctx.cobrar({ uso: 'verificar_pregunta', modelo: ctx.modeloDelVerificador, entrada: usage?.inputTokens ?? 0, salida: usage?.outputTokens ?? 0, ok })
          },
          alVeredicto: ({ pregunta, estado, causa, aceptadas }) => {
            // L31: las formas que faltaban, antes de que la pregunta se emita (se copia después de este aviso).
            if (aceptadas) pregunta.acceptedAnswers = aceptadas
            estados.set(String(pregunta.question ?? ''), { estado, causa })
            if (estado === 'ok' || estado === 'mal') conVeredicto.add(pregunta)
          },
        },
        enVivo: {
          alPregunta: ({ pregunta, sinVerificar }) => {
            const q = pregunta as unknown as Record<string, unknown>
            if (sinVerificar) {
              descartadas++
              desglose.verificador++
              return
            }
            const veredicto = estados.get(String(q.question ?? ''))
            // Una verificable solo entra con veredicto «ok»; el resto de los tipos no tiene clave única (`no_aplica`).
            const verificacion = esVerificable(q as { type?: string }, { paraElBanco: true }) ? (veredicto?.estado === 'ok' ? 'ok' : null) : 'no_aplica'
            if (!verificacion) {
              descartadas++
              desglose[veredicto?.causa === 'vencido' ? 'vencido' : 'verificador']++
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
  return { preguntas, descartadas, desglose, despuesDeVerificar }
}

/** Ya hay un lote «corriendo» para el programa (el índice único de la 080). La ruta lo cuenta como 409. */
export class LoteCorriendoError extends Error {
  constructor() {
    super('Ya hay un lote «corriendo» para este programa (uno solo a la vez).')
    this.name = 'LoteCorriendoError'
  }
}

/**
 * Las dependencias de un lote que corre desde la ruta del admin: la base de la app (`@/lib/db`) y el gasto anotado en `ai_usage_log`
 * con `endpoint = 'banco_programa'`. El modelo y la generación entran por parámetro (la ruta los pasa; los tests, simulados).
 */
export function depsDelLoteDeLaRuta(params: {
  modeloPara: DepsDelLote['modeloPara']
  generarTema: DepsDelLote['generarTema']
  log?: (mensaje: string) => void
}): DepsDelLote {
  return {
    modeloPara: params.modeloPara,
    // L69-7: solo las del tema. Antes, por cada tema se releían las activas de TODO el programa para contar las de uno.
    stockDeTema: async (programaId, temaClave) => {
      const delTema = await preguntasDelTema(programaId, temaClave, { tambienNoAptas: true })
      return {
        // C469: cuentan como stock las que siguen siendo aptas; las previas son todas (contra esas deduplica `sumarAlBanco`).
        activas: delTema.filter((p) => aptaParaElBanco(p.pregunta)).length,
        previas: enunciadosDe(delTema),
        salteadas: delTema.filter((p) => !p.pregunta || typeof p.pregunta !== 'object').length,
      }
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
        if ((error as { code?: string }).code === '23505') throw new LoteCorriendoError()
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
    generarTema: params.generarTema,
    precio: estimateCostUsd,
    anotarUso: async (fila) => {
      try {
        await sql`
          INSERT INTO ai_usage_log (user_id, is_guest, endpoint, model, status, input_tokens, output_tokens, estimated_cost_usd, created_at)
          VALUES (${fila.userId}, ${fila.isGuest}, ${fila.endpoint}, ${fila.model}, ${fila.status}, ${fila.inputTokens}, ${fila.outputTokens}, ${fila.costUsd}, NOW())
        `
      } catch (error) {
        captureRouteFailure(error, { endpoint: 'lib/programas-compartidos-banco-server', operation: 'anotarUsoDelBanco' })
      }
    },
    log: params.log ?? (() => {}),
  }
}

export interface MateriaParaElBanco {
  programaId: number
  /** El programa es de un instituto (`institucion_id`). */
  programaConInstituto: boolean
  /** El temario del programa en el servidor (la autoridad de los temas que entran al banco). */
  temario: unknown
  /** La copia de la alumna: sus temas, con sus ids. */
  unidades: ProgramUnit[]
  area: string | null
  /** El nombre de la materia en la base (`teacher_programs.subject_name`). */
  subject: string
}

/** COM2d · Lo que el banco necesita de la materia personal: su programa compartido, el temario de éste y la copia de la alumna. null si no tiene programa o no hay 080. */
export function materiaParaElBanco(materiaId: number): Promise<MateriaParaElBanco | null> {
  return conValvula<MateriaParaElBanco | null>('materiaParaElBanco', null, async () => {
    const filas = (await sql`
      SELECT pc.id AS programa_id, pc.institucion_id, pc.temario, t.units, t.pedagogy_profile, t.subject_name
      FROM teacher_programs t
      JOIN programas_compartidos pc ON pc.id = (to_jsonb(t) ->> 'programa_compartido_id')::int
      WHERE t.id = ${materiaId}
    `) as { programa_id: number; institucion_id: number | null; temario: unknown; units: unknown; pedagogy_profile: unknown; subject_name: string }[]
    const f = filas[0]
    if (!f) return null
    const area = ((f.pedagogy_profile ?? {}) as { area?: unknown }).area
    return {
      programaId: Number(f.programa_id),
      programaConInstituto: f.institucion_id != null,
      temario: f.temario,
      unidades: normalizeUnits(f.units),
      area: typeof area === 'string' ? area : null,
      subject: String(f.subject_name ?? ''),
    }
  })
}
