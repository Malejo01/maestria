/**
 * Persistencia del uso de IA: precios, conteo por ventana deslizante y el par
 * insert/update que envuelve cada llamada a Gemini.
 *
 * Una fila de `ai_usage_log` por llamada sirve para las dos cosas que necesita
 * el proyecto: contar (rate limiting) y sumar (dashboard de costo). La fila se
 * escribe ANTES de llamar al modelo y se completa después — ese orden es lo que
 * evita que dos requests simultáneos pasen el mismo chequeo, y hace que una
 * llamada que explota a mitad de camino igual quede contabilizada. Gemini
 * factura el intento aunque el parseo falle del lado nuestro.
 */
import { esIdDeLaBase } from '@/lib/id-valido'
import { errorParaLog } from '@/lib/log-seguro'
import { sql } from '@/lib/db'
import type { AiBucket } from '@/lib/ai-rate-limit'

/**
 * USD por millón de tokens. Verificado contra la tarifa pública de la API de
 * Gemini en agosto de 2026; si Google la cambia, este objeto es el único lugar
 * que hay que tocar. Ojo: en los modelos 2.5 los "thinking tokens" se facturan
 * como salida, así que el costo real puede superar al estimado en prompts que
 * razonan mucho. Preferimos subestimar acá y que el kill switch de presupuesto
 * (que mira el total, no la llamada) sea la red de contención.
 */
export const MODEL_PRICING_USD_PER_MTOK: Record<string, { input: number; output: number }> = {
  'gemini-2.5-flash': { input: 0.15, output: 1.25 },
  'gemini-2.5-flash-lite': { input: 0.1, output: 0.4 },
  // Tarifa estándar pública verificada el 30/09/2026 (entrada de texto).
  'gemini-3.1-flash-lite': { input: 0.25, output: 1.5 },
  // Tanda AH: Claude por el AI Gateway de Vercel (precios del Gateway verificados el 30/11/2026).
  // La clave es el id SIN el prefijo `anthropic/`, que es el que guarda ai_usage_log (lib/modelos-ia.ts).
  // Haiku: hasta 100K tokens de entrada.
  'claude-haiku-5-5': { input: 0.1, output: 0.5 },
  'claude-sonnet-5-5': { input: 2, output: 10 },
  // Tanda AJ: evaluador de calidad opcional (MAESTRIA_MODELO_EVALUAR_CALIDAD=anthropic/claude-opus-5).
  'claude-opus-5': { input: 5, output: 25 },
}

const FALLBACK_PRICING = MODEL_PRICING_USD_PER_MTOK['gemini-2.5-flash']

export function estimateCostUsd(model: string, inputTokens: number, outputTokens: number): number {
  const pricing = MODEL_PRICING_USD_PER_MTOK[model] ?? FALLBACK_PRICING
  const cost = (inputTokens / 1_000_000) * pricing.input + (outputTokens / 1_000_000) * pricing.output
  // La columna es NUMERIC(12,6); redondear acá evita que Postgres lo haga por
  // su cuenta y que el total del dashboard no cierre con la suma de las filas.
  return Math.round(cost * 1_000_000) / 1_000_000
}

/**
 * Presupuesto diario de todo el proyecto. Es la única protección contra el
 * escenario que los límites por usuario no cubren: muchos usuarios legítimos
 * de golpe. Configurable por env para poder subirlo sin redeploy.
 */
export const DEFAULT_DAILY_BUDGET_USD = 15

export function dailyBudgetUsd(): number {
  const raw = Number(process.env.AI_DAILY_BUDGET_USD)
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_DAILY_BUDGET_USD
}

/**
 * Sub-tope para invitados DENTRO del presupuesto global, no una bolsa aparte:
 * lo que gastan los invitados sigue sumando al total, pero ellos se cortan
 * mucho antes de que el total se acerque al global.
 *
 * Existe porque crear un invitado es gratis (basta un código de aula y un
 * nombre), así que el límite por usuario no acota nada: cada invitado nuevo
 * trae su cupo limpio. Sin este sub-tope, un script que fabrica invitados
 * agota el global en minutos, y el global corta también a los alumnos
 * logueados en medio de una clase. Con él, lo peor que puede hacer un abuso
 * anónimo es dejar sin IA a los demás invitados.
 *
 * Si se configura por encima del global deja de servir como sub-tope; el
 * global sigue cortando igual.
 */
export const DEFAULT_GUEST_DAILY_BUDGET_USD = 3

export function guestDailyBudgetUsd(): number {
  const raw = Number(process.env.AI_GUEST_DAILY_BUDGET_USD)
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_GUEST_DAILY_BUDGET_USD
}

export interface UsageWindow {
  usedInDay: number
  usedInHour: number
  oldestInDay: Date | null
  oldestInHour: Date | null
}

/**
 * Cuenta lo consumido por un usuario en un bucket. Las dos ventanas salen en
 * una sola consulta: son el mismo scan de índice y el round trip a Neon es lo
 * caro, no el filtro.
 */
export async function readUsageWindow(userId: string, bucket: AiBucket): Promise<UsageWindow> {
  const rows = (await sql`
    SELECT
      COUNT(*)::int AS used_in_day,
      COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '1 hour')::int AS used_in_hour,
      MIN(created_at) AS oldest_in_day,
      MIN(created_at) FILTER (WHERE created_at > NOW() - INTERVAL '1 hour') AS oldest_in_hour
    FROM ai_usage_log
    WHERE user_id = ${userId}
      AND endpoint = ${bucket}
      AND created_at > NOW() - INTERVAL '24 hours'
  `) as {
    used_in_day: number
    used_in_hour: number
    oldest_in_day: string | Date | null
    oldest_in_hour: string | Date | null
  }[]

  const row = rows[0]
  const toDate = (value: string | Date | null | undefined) => (value ? new Date(value) : null)

  return {
    usedInDay: Number(row?.used_in_day ?? 0),
    usedInHour: Number(row?.used_in_hour ?? 0),
    oldestInDay: toDate(row?.oldest_in_day),
    oldestInHour: toDate(row?.oldest_in_hour),
  }
}

export interface DailySpend {
  totalUsd: number
  /** La parte del total que gastaron invitados. */
  guestUsd: number
}

/**
 * Gasto estimado en la ventana deslizante de 24 h, para el kill switch y el
 * sub-tope de invitados. Las dos sumas salen del mismo scan. Los `::float8`
 * no son decorativos: sin ellos Neon devuelve el NUMERIC como string.
 */
export async function readDailySpend(): Promise<DailySpend> {
  const rows = (await sql`
    SELECT
      COALESCE(SUM(estimated_cost_usd), 0)::float8 AS spent,
      COALESCE(SUM(estimated_cost_usd) FILTER (WHERE is_guest), 0)::float8 AS guest_spent
    FROM ai_usage_log
    WHERE created_at > NOW() - INTERVAL '24 hours'
  `) as { spent: number; guest_spent: number }[]

  return {
    totalUsd: Number(rows[0]?.spent ?? 0),
    guestUsd: Number(rows[0]?.guest_spent ?? 0),
  }
}

// ─── Agregados para el dashboard interno ────────────────────────────────────

export interface DailySpendRow {
  day: string
  /**
   * Días transcurridos, calculado por Postgres. La posición en el array no
   * sirve para etiquetar "Hoy": un día sin ninguna llamada no genera fila, y
   * la primera pasaría a mentir.
   */
  daysAgo: number
  calls: number
  costUsd: number
  errors: number
}

export interface GroupedSpendRow {
  key: string
  calls: number
  costUsd: number
  inputTokens: number
  outputTokens: number
  errors: number
}

export interface AiUsageReport {
  spendTodayUsd: number
  spendWeekUsd: number
  spendMonthUsd: number
  callsToday: number
  budgetUsd: number
  /** Filas anteriores a la migración 016: cuentan como llamada, no como costo. */
  unpricedCalls: number
  daily: DailySpendRow[]
  byEndpoint: GroupedSpendRow[]
  byModel: GroupedSpendRow[]
}

/**
 * Todo lo que muestra `/admin/ai-usage`, en cuatro consultas paralelas.
 *
 * `estimated_cost_usd` es NULL en las filas que quedaron de antes de la 016 y
 * en las que fallaron sin reportar tokens. Se suman como 0 pero se cuentan
 * aparte en `unpricedCalls`, para que el número de la pantalla no aparente una
 * precisión que no tiene.
 */
export async function readAiUsageReport(): Promise<AiUsageReport> {
  const [totals, daily, byEndpoint, byModel] = await Promise.all([
    sql`
      SELECT
        COALESCE(SUM(estimated_cost_usd) FILTER (WHERE created_at > NOW() - INTERVAL '24 hours'), 0)::float8 AS today,
        COALESCE(SUM(estimated_cost_usd) FILTER (WHERE created_at > NOW() - INTERVAL '7 days'), 0)::float8 AS week,
        COALESCE(SUM(estimated_cost_usd), 0)::float8 AS month,
        COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '24 hours')::int AS calls_today,
        COUNT(*) FILTER (WHERE estimated_cost_usd IS NULL)::int AS unpriced
      FROM ai_usage_log
      WHERE created_at > NOW() - INTERVAL '30 days'
    `,
    sql`
      SELECT
        TO_CHAR((created_at AT TIME ZONE 'America/Argentina/Buenos_Aires')::date, 'YYYY-MM-DD') AS day,
        -- Calculado por Postgres para que "Hoy" no dependa del huso horario
        -- del server que renderiza ni de la posición de la fila en el array.
        -- LS476: el día es el de Argentina (antes tomaba el día UTC del servidor).
        ((NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date - (created_at AT TIME ZONE 'America/Argentina/Buenos_Aires')::date)::int AS days_ago,
        COUNT(*)::int AS calls,
        COALESCE(SUM(estimated_cost_usd), 0)::float8 AS cost,
        COUNT(*) FILTER (WHERE status = 'error')::int AS errors
      FROM ai_usage_log
      WHERE created_at > NOW() - INTERVAL '30 days'
      GROUP BY 1, 2
      ORDER BY 1 DESC
    `,
    sql`
      SELECT
        endpoint AS key,
        COUNT(*)::int AS calls,
        COALESCE(SUM(estimated_cost_usd), 0)::float8 AS cost,
        COALESCE(SUM(input_tokens), 0)::int AS input_tokens,
        COALESCE(SUM(output_tokens), 0)::int AS output_tokens,
        COUNT(*) FILTER (WHERE status = 'error')::int AS errors
      FROM ai_usage_log
      WHERE created_at > NOW() - INTERVAL '30 days'
      GROUP BY 1
      ORDER BY cost DESC
    `,
    sql`
      SELECT
        model AS key,
        COUNT(*)::int AS calls,
        COALESCE(SUM(estimated_cost_usd), 0)::float8 AS cost,
        COALESCE(SUM(input_tokens), 0)::int AS input_tokens,
        COALESCE(SUM(output_tokens), 0)::int AS output_tokens,
        COUNT(*) FILTER (WHERE status = 'error')::int AS errors
      FROM ai_usage_log
      WHERE created_at > NOW() - INTERVAL '30 days'
      GROUP BY 1
      ORDER BY cost DESC
    `,
  ])

  // AQ5: las columnas que seleccionan las consultas de arriba (antes, `any`).
  type FilaDeTotales = { today?: unknown; week?: unknown; month?: unknown; calls_today?: unknown; unpriced?: unknown }
  type FilaAgrupada = { key: unknown; calls: unknown; cost: unknown; input_tokens: unknown; output_tokens: unknown; errors: unknown }
  type FilaDiaria = { day: unknown; days_ago: unknown; calls: unknown; cost: unknown; errors: unknown }
  const totalsRow = (totals as FilaDeTotales[])[0] ?? {}
  const toGrouped = (rows: FilaAgrupada[]): GroupedSpendRow[] =>
    rows.map((row) => ({
      key: String(row.key),
      calls: Number(row.calls),
      costUsd: Number(row.cost),
      inputTokens: Number(row.input_tokens),
      outputTokens: Number(row.output_tokens),
      errors: Number(row.errors),
    }))

  return {
    spendTodayUsd: Number(totalsRow.today ?? 0),
    spendWeekUsd: Number(totalsRow.week ?? 0),
    spendMonthUsd: Number(totalsRow.month ?? 0),
    callsToday: Number(totalsRow.calls_today ?? 0),
    unpricedCalls: Number(totalsRow.unpriced ?? 0),
    budgetUsd: dailyBudgetUsd(),
    daily: (daily as FilaDiaria[]).map((row) => ({
      day: String(row.day),
      daysAgo: Number(row.days_ago),
      calls: Number(row.calls),
      costUsd: Number(row.cost),
      errors: Number(row.errors),
    })),
    byEndpoint: toGrouped(byEndpoint as FilaAgrupada[]),
    byModel: toGrouped(byModel as FilaAgrupada[]),
  }
}

/**
 * Reserva la fila antes de llamar al modelo. Devuelve el id para completarla
 * después, o null si la escritura falló: en ese caso la llamada sigue adelante
 * sin registro. Es una decisión consciente — un problema de bookkeeping no
 * debería dejar sin practicar a un alumno — y el kill switch global sigue
 * cubriendo el peor caso.
 *
 * EQE2.2 · Salvo que la cuenta ya no exista (la borraron y esta sesión quedó abierta en otro aparato): sin fila no hay tope por
 * persona ni gasto contado, así que ahí lanza `CuentaInexistente` y no se llama al modelo.
 */
export class CuentaInexistente extends Error {
  override name = 'CuentaInexistente'
}

export async function startAiUsage(params: {
  userId: string
  isGuest: boolean
  bucket: AiBucket
  model: string
  /** L48-5 (J2, migración 085): la materia para la que se generó. Solo queda si es de `userId`. */
  materiaId?: number | null
}): Promise<number | null> {
  const sinMateria = () => sql`
      INSERT INTO ai_usage_log (user_id, is_guest, endpoint, model, status, created_at)
      VALUES (${params.userId}, ${params.isGuest}, ${params.bucket}, ${params.model}, 'pending', NOW())
      RETURNING id
    `
  // La subconsulta deja NULL si la materia no existe o es de otra persona: así el único 23503 posible es el de la cuenta.
  const conMateria = (materiaId: number) => sql`
      INSERT INTO ai_usage_log (user_id, is_guest, endpoint, model, teacher_program_id, status, created_at)
      VALUES (${params.userId}, ${params.isGuest}, ${params.bucket}, ${params.model},
        (SELECT id FROM teacher_programs WHERE id = ${materiaId} AND user_id = ${params.userId}), 'pending', NOW())
      RETURNING id
    `
  try {
    let rows: { id: number }[]
    if (esIdDeLaBase(params.materiaId)) {
      try {
        rows = (await conMateria(params.materiaId as number)) as { id: number }[]
      } catch (error) {
        // Válvula: sin la 085, la fila como siempre.
        if ((error as { code?: unknown } | null)?.code !== '42703') throw error
        rows = (await sinMateria()) as { id: number }[]
      }
    } else rows = (await sinMateria()) as { id: number }[]

    return rows[0]?.id ?? null
  } catch (error) {
    if ((error as { code?: unknown } | null)?.code === '23503') throw new CuentaInexistente()
    console.error('[ai-usage] no se pudo reservar la fila de uso', errorParaLog(error))
    return null
  }
}

/**
 * AS0 · Una llamada del verificador de claves, en una sola fila de `ai_usage_log` con
 * `endpoint = 'verificar_pregunta'`. Ese endpoint NO es un bucket de límite: el rate limit cuenta
 * `endpoint = bucket`, así que no descuenta del tope de IA de la profe (es parte de generar),
 * pero el costo sí suma al gasto del día. Nunca lanza.
 */
export async function registrarLlamadaDeVerificador(params: {
  userId: string
  isGuest: boolean
  model: string
  ok: boolean
  usage?: AiSdkUsage | null
}): Promise<void> {
  const inputTokens = params.usage?.inputTokens ?? null
  const outputTokens = params.usage?.outputTokens ?? null
  // LS414b: una llamada que falló pero gastó (corte por `length`) también se cobra; sin tokens, queda sin costo.
  const cost = inputTokens != null && outputTokens != null && (params.ok || inputTokens + outputTokens > 0) ? estimateCostUsd(params.model, inputTokens, outputTokens) : null
  try {
    await sql`
      INSERT INTO ai_usage_log (user_id, is_guest, endpoint, model, status, input_tokens, output_tokens, estimated_cost_usd, created_at)
      VALUES (${params.userId}, ${params.isGuest}, 'verificar_pregunta', ${params.model}, ${params.ok ? 'ok' : 'error'}, ${inputTokens}, ${outputTokens}, ${cost}, NOW())
    `
  } catch (error) {
    console.error('[ai-usage] no se pudo anotar la llamada del verificador', errorParaLog(error))
  }
}

/**
 * Forma del `usage` que devuelven generateObject/generateText en el AI SDK v6.
 * Los campos son opcionales porque el proveedor puede no reportarlos.
 */
export interface AiSdkUsage {
  inputTokens?: number
  outputTokens?: number
  totalTokens?: number
}

/**
 * LS409 · El `usage` que el SDK adjunta a un error de generación (`NoObjectGeneratedError` lo trae): una llamada que
 * falla por `length` gasta los mismos tokens que una que sale bien, y tiene que quedar anotada. `undefined` si el
 * error no trae uso (una caída de red, un 429): ahí no se gastó nada que contar.
 */
export function usoDelError(error: unknown): AiSdkUsage | undefined {
  const u = (error as { usage?: unknown } | null | undefined)?.usage
  if (!u || typeof u !== 'object') return undefined
  const { inputTokens, outputTokens, totalTokens } = u as Record<string, unknown>
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
  if (num(inputTokens) === undefined && num(outputTokens) === undefined) return undefined
  return { inputTokens: num(inputTokens), outputTokens: num(outputTokens), totalTokens: num(totalTokens) }
}

/**
 * LS414 · Corre una llamada al modelo y, si lanza con un `usage` adjunto (un corte por `length` gasta lo mismo que una
 * respuesta buena), lo entrega a `alUso` ANTES de relanzar. En el éxito no llama a `alUso`: lo anota quien llama con el
 * `usage` de la respuesta, así cada llamada queda anotada una sola vez.
 */
export async function conUsoAunqueFalle<T>(llamada: () => PromiseLike<T> | T, alUso?: (usage: AiSdkUsage | undefined) => void): Promise<T> {
  try {
    return await llamada()
  } catch (error) {
    const uso = usoDelError(error)
    if (uso) alUso?.(uso)
    throw error
  }
}

/**
 * Acumulador para los handlers que hacen varias llamadas por request (
 * generate-quiz reintenta hasta tres veces y el modo mixto genera dos tandas).
 * El rate limit cuenta la request, pero el costo tiene que sumar todo lo que
 * realmente se le pidió al modelo.
 */
export function sumUsage(...parts: (AiSdkUsage | null | undefined)[]): AiSdkUsage {
  let inputTokens = 0
  let outputTokens = 0

  for (const part of parts) {
    inputTokens += part?.inputTokens ?? 0
    outputTokens += part?.outputTokens ?? 0
  }

  return { inputTokens, outputTokens, totalTokens: inputTokens + outputTokens }
}

/**
 * Cierra la fila con los tokens reales y devuelve el costo estimado (null si el
 * proveedor no reportó tokens), para que el llamador pueda mantener al día su
 * acumulado sin volver a consultar la base. Nunca lanza.
 */
export async function finishAiUsage(
  usageId: number | null,
  params: { model: string; usage?: AiSdkUsage | null }
): Promise<number | null> {
  if (usageId == null) return null

  const inputTokens = params.usage?.inputTokens ?? null
  const outputTokens = params.usage?.outputTokens ?? null
  const cost =
    inputTokens != null && outputTokens != null
      ? estimateCostUsd(params.model, inputTokens, outputTokens)
      : null

  try {
    await sql`
      UPDATE ai_usage_log
      SET status = 'ok',
          input_tokens = ${inputTokens},
          output_tokens = ${outputTokens},
          estimated_cost_usd = ${cost}
      WHERE id = ${usageId}
    `
  } catch (error) {
    console.error('[ai-usage] no se pudo cerrar la fila de uso', errorParaLog(error))
  }

  return cost
}

/**
 * Marca la llamada como fallida. La fila se conserva y sigue contando contra el
 * límite: el intento igual se facturó del lado de Google.
 */
export async function failAiUsage(usageId: number | null, params?: { model: string; usage?: AiSdkUsage | null }): Promise<void> {
  if (usageId == null) return

  // LS414: una llamada que falló pero gastó tokens (corte por `length`) los deja anotados; sin uso, queda como siempre.
  const inputTokens = params?.usage?.inputTokens ?? null
  const outputTokens = params?.usage?.outputTokens ?? null
  const conGasto = params != null && ((inputTokens ?? 0) > 0 || (outputTokens ?? 0) > 0)
  try {
    if (conGasto) {
      const cost = inputTokens != null && outputTokens != null ? estimateCostUsd(params.model, inputTokens, outputTokens) : null
      await sql`
        UPDATE ai_usage_log
        SET status = 'error',
            input_tokens = ${inputTokens},
            output_tokens = ${outputTokens},
            estimated_cost_usd = ${cost}
        WHERE id = ${usageId} AND status = 'pending'
      `
    } else {
      await sql`UPDATE ai_usage_log SET status = 'error' WHERE id = ${usageId} AND status = 'pending'`
    }
  } catch (error) {
    console.error('[ai-usage] no se pudo marcar la fila como fallida', errorParaLog(error))
  }
}

/**
 * Y1 (ronda Y): en la fila de una generación, cuántas preguntas devolvió el
 * modelo y cuántas descartaron los validadores. Sin la 049 (42703) no hace
 * nada: es un dato para /admin/salud, nunca motivo para que falle la generación.
 */
export async function anotarGeneracion(usageId: number | null, cuentas: { crudas: number; descartadas: number }): Promise<void> {
  if (usageId == null) return
  try {
    await sql`
      UPDATE ai_usage_log SET preguntas_crudas = ${cuentas.crudas}, preguntas_descartadas = ${cuentas.descartadas}
      WHERE id = ${usageId}
    `
  } catch (error) {
    if ((error as { code?: string })?.code !== '42703') console.error('[ai-usage] no se pudo anotar la generación', errorParaLog(error))
  }
}
