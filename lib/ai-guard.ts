/**
 * Punto único por el que pasa toda llamada a Gemini.
 *
 * Une las barreras que protegen la factura, en orden de menor a mayor costo de
 * evaluación: identidad → presupuesto global → sub-tope de invitados → límite
 * por usuario.
 * Un handler queda así:
 *
 *   const guard = await guardAiCall({ bucket: 'feedback', nivel })
 *   if (!guard.ok) return guard.response
 *   try {
 *     const result = await generateText({ ... })
 *     await guard.finish(result.usage)
 *   } catch (error) {
 *     await guard.fail()
 *     throw error
 *   }
 *
 * Las escrituras a `ai_usage_log` (`finishAiUsage`/`failAiUsage`) atrapan sus
 * propios errores de SQL, pero `finish` SÍ puede lanzar por otras causas: un
 * `usage` malformado o `sumarAlGasto`. Si lanza, suelta el candado y relanza,
 * así que quien llama tiene que cerrar con `catch → fail()` (como arriba):
 * `fail()` vuelve a cerrar la fila y no pisa una que ya quedó `ok`. Sin ese
 * catch, un relanzamiento deja la fila en `pending`. `fail` solo lanza si su
 * propia escritura lanza, y también suelta el candado.
 */
import { respuestaSinSesion } from '@/lib/sesion-vencida'
import { getViewer, type Viewer } from '@/lib/auth-session'
import {
  evaluateAiRateLimit,
  isAdminEmail,
  rateLimitMessage,
  type AiActor,
  type AiBucket,
} from '@/lib/ai-rate-limit'
import {
  dailyBudgetUsd,
  anotarGeneracion,
  estimateCostUsd,
  failAiUsage,
  finishAiUsage,
  guestDailyBudgetUsd,
  readDailySpend,
  readUsageWindow,
  startAiUsage,
  type AiSdkUsage,
  type DailySpend,
} from '@/lib/ai-usage'
import { avisarMitadDelTopeDeInvitados, captureAiBudgetCutoff } from '@/lib/observability'
import { AI_MODEL } from '@/lib/ai-model'
import { errorParaLog } from '@/lib/log-seguro'
import { idModeloPara, type AlRespaldo, type UsoIA } from '@/lib/modelos-ia'

export const DEFAULT_AI_MODEL = AI_MODEL

export interface AiGuardGranted {
  ok: true
  viewer: Viewer
  actor: AiActor
  /** Cierra la fila de uso con los tokens reales. Idempotente: la fila se cierra una sola vez (LS240b); la segunda llamada, a `finish` o a `fail`, no hace nada. */
  finish: (usage?: AiSdkUsage | null) => Promise<void>
  /** Marca el intento como fallido; la fila igual cuenta contra el límite. Idempotente y no pisa una fila ya cerrada (LS240b). */
  fail: (usage?: AiSdkUsage | null) => Promise<void>
  /** Y1: cuántas preguntas devolvió el modelo y cuántas descartaron los validadores (sin la 049, nada). */
  anotarGeneracion?: (cuentas: { crudas: number; descartadas: number }) => Promise<void>
  /**
   * AH3: se pasa como `modeloPara(uso, { alRespaldo: guard.alRespaldo })`. Cuando el principal falla y
   * se reintenta con el respaldo se abre una fila con el modelo REAL del respaldo, que se cierra en
   * cuanto ESA llamada termina (ok con sus tokens, o error). La fila de la request (la del principal)
   * se cierra en `finish` con lo que quede después de descontar lo del respaldo; si no quedó nada
   * (el principal nunca anduvo), queda en 'error'. Una request con varias llamadas (revancha) queda
   * bien anotada aunque unas caigan al respaldo y otras no. AM1: también vale en paralelo (los lotes de generateQuiz): cada llamada abre
   * y cierra SU fila, y `finish` descuenta la suma de lo cerrado recién cuando terminaron todas (la ruta espera a todos los lotes).
   */
  alRespaldo?: AlRespaldo
}

export type AiGuardResult = AiGuardGranted | { ok: false; response: Response }

export interface GuardAiCallOptions {
  /** EQD4.4 · Las que usa el alumno a mitad de un cuestionario: sin nadie, «sesión vencida». */
  avisaSinSesion?: boolean
  bucket: AiBucket
  model?: string
  /** AH2: el uso (lib/modelos-ia.ts). Se anota el id del modelo que ese uso tenga configurado. */
  uso?: UsoIA
  /** Ajusta el tono del mensaje de corte (primaria recibe otro registro). */
  nivel?: string | null
  /**
   * Rol efectivo, cuando el handler ya lo verificó por su cuenta. Las rutas de
   * docente lo pasan explícito porque el rol del JWT puede estar desactualizado
   * y no queremos que un docente recién promovido choque contra el 0 de alumno.
   */
  actor?: Exclude<AiActor, 'admin'>
  /**
   * Forma del cuerpo de error. generate-quiz responde `{ questions: [], ... }`
   * porque su cliente espera siempre esa clave.
   */
  errorBody?: (message: string) => Record<string, unknown>
  /**
   * P4: a quién se le cobra la llamada (límite por usuario y fila de uso),
   * cuando no es quien la pide. La práctica extra de una tarea la pide el
   * alumno (o el invitado) y cuenta en el límite del DOCENTE de esa tarea. La
   * identidad se sigue exigiendo a quien pide; el presupuesto global, igual.
   */
  cobrarA?: { id: string; email: string | null }
  /** L48-5 (J2): la materia para la que genera la docente; queda en la fila de uso (lib/ai-usage.ts). */
  materiaId?: number | null
}

/**
 * El gasto del día cambia despacio y se consulta en cada llamada, así que se
 * cachea por instancia de lambda. El precio de la caché es sobrepasar el
 * presupuesto por lo que se gaste en un minuto — muy por debajo del margen de
 * error del propio estimado, que no cuenta thinking tokens.
 */
const SPEND_CACHE_MS = 60_000
let spendCache: { value: DailySpend; at: number } | null = null

async function dailySpendCached(): Promise<DailySpend> {
  const now = Date.now()
  if (spendCache && now - spendCache.at < SPEND_CACHE_MS) return spendCache.value

  const value = await readDailySpend()
  spendCache = { value, at: now }
  return value
}

/**
 * LS259: marca la fila como fallida sin que un problema de la base tape la respuesta.
 * Para los catch y los callbacks donde ya no se puede (o no conviene) propagar el error de `fail`.
 */
export async function cerrarComoFallida(guard: { fail: (usage?: AiSdkUsage | null) => Promise<void> }, usage?: AiSdkUsage | null): Promise<void> {
  try {
    await guard.fail(usage)
  } catch (error) {
    // LS318: no se relanza (el cierre nunca tumba la respuesta), pero una fila de uso que queda «pending» falsea el gasto del día:
    // se avisa. Sólo el nombre y el código del error (errorParaLog), nunca el objeto: puede arrastrar el pedido.
    console.error('[ai-guard] no se pudo cerrar como fallida la fila de uso:', errorParaLog(error))
  }
}

/** Para tests y para forzar una relectura después de un cambio de presupuesto. */
export function resetDailySpendCache(): void {
  spendCache = null
}

function resolveActor(viewer: Viewer, override?: Exclude<AiActor, 'admin'>): AiActor {
  if (isAdminEmail(viewer.email)) return 'admin'
  if (override) return override
  if (viewer.isGuest) return 'guest'
  return viewer.role === 'DOCENTE' ? 'docente' : 'alumno'
}

function jsonError(
  message: string,
  status: number,
  extra: Record<string, unknown>,
  headers?: Record<string, string>
): Response {
  return Response.json({ error: message, ...extra }, { status, headers })
}

export async function guardAiCall(options: GuardAiCallOptions): Promise<AiGuardResult> {
  const { bucket, nivel, errorBody } = options
  const model = options.model ?? (options.uso ? idModeloPara(options.uso) : DEFAULT_AI_MODEL)
  const extra = (message: string) => (errorBody ? errorBody(message) : {})

  const viewer = await getViewer()
  if (!viewer) {
    if (options.avisaSinSesion) return { ok: false, response: respuestaSinSesion() }
    return {
      ok: false,
      response: jsonError(
        'Necesitás iniciar sesión (o entrar a un aula con tu código) para usar esta función.',
        401,
        extra('unauthenticated')
      ),
    }
  }

  // P4: la cuenta a la que se le carga la llamada. Por defecto, quien la pide.
  const cuenta: Viewer = options.cobrarA
    ? { id: options.cobrarA.id, email: options.cobrarA.email, role: 'DOCENTE', isGuest: false, displayName: '' }
    : viewer
  const actor = options.cobrarA ? resolveActor(cuenta, 'docente') : resolveActor(viewer, options.actor)

  // El kill switch va antes que el límite por usuario y no lo saltea nadie,
  // ni siquiera la allowlist de admin: acá el objetivo es la factura, no el
  // abuso individual.
  const budget = dailyBudgetUsd()
  const spent = await dailySpendCached()
  if (spent.totalUsd >= budget) {
    captureAiBudgetCutoff({ pool: 'global', bucket, spentUsd: spent.totalUsd, budgetUsd: budget })
    return {
      ok: false,
      response: jsonError(
        'La generación con IA está pausada por hoy porque se alcanzó el presupuesto diario. Volvé mañana y va a estar disponible de nuevo.',
        503,
        { ...extra('budget_exhausted'), budgetExhausted: true },
        { 'Retry-After': '3600' }
      ),
    }
  }

  // Sub-tope de invitados: va después del global (que corta a todos y tiene
  // prioridad en el mensaje) y antes del límite por usuario, que para un
  // invitado no acota nada — fabricar otro invitado es gratis. Se decide por
  // `viewer.isGuest` y no por el actor, porque es la misma columna que suma
  // `readDailySpend`: si el guard y la suma no miran lo mismo, el tope no
  // corta a quien lo gastó.
  if (cuenta.isGuest) {
    const guestBudget = guestDailyBudgetUsd()
    // LS327b: solo avisa (Sentry, uno por día); no cambia el tope.
    avisarMitadDelTopeDeInvitados({ spentUsd: spent.guestUsd, budgetUsd: guestBudget })
    if (spent.guestUsd >= guestBudget) {
      captureAiBudgetCutoff({ pool: 'guest', bucket, spentUsd: spent.guestUsd, budgetUsd: guestBudget })
      const message =
        'La práctica con IA para invitados llegó al límite de hoy. No hiciste nada mal: ingresá con tu cuenta de Google para seguir, o volvé a probar mañana.'
      return {
        ok: false,
        response: jsonError(
          message,
          429,
          { ...extra(message), rateLimited: true, guestBudgetExhausted: true },
          { 'Retry-After': '3600' }
        ),
      }
    }
  }

  const window = await readUsageWindow(cuenta.id, bucket)
  const decision = evaluateAiRateLimit({
    bucket,
    actor,
    usedInDay: window.usedInDay,
    usedInHour: window.usedInHour,
    oldestInDay: window.oldestInDay,
    oldestInHour: window.oldestInHour,
  })

  if (!decision.allowed) {
    const message = rateLimitMessage(decision, { actor, nivel })
    const status = decision.reason === 'blocked_for_role' ? 403 : 429

    return {
      ok: false,
      response: jsonError(
        message,
        status,
        {
          ...extra(message),
          rateLimited: status === 429,
          // El cliente viejo de generate-quiz leía esta clave; se mantiene para
          // no romper builds desplegados mientras rota la caché de Vercel.
          guestLimitReached: status === 429 && actor === 'guest',
          retryAfterSeconds: decision.retryAfterSeconds,
        },
        status === 429 ? { 'Retry-After': String(decision.retryAfterSeconds) } : undefined
      ),
    }
  }

  let usageId: number | null
  try {
    usageId = await startAiUsage({
      userId: cuenta.id,
      isGuest: cuenta.isGuest,
      bucket,
      model,
      materiaId: options.materiaId,
    })
  } catch (error) {
    // EQE2.2: la cuenta se borró y esta sesión quedó abierta. No se llama al modelo.
    if ((error as Error | null)?.name !== 'CuentaInexistente') throw error
    return { ok: false, response: respuestaSinSesion() }
  }

  const sumarAlGasto = (cost: number | null) => {
    // Sumar el costo recién medido mantiene la caché caliente y aproximada,
    // en vez de invalidarla y forzar un SELECT en cada request — que era
    // justo lo que la caché venía a evitar.
    if (cost != null && spendCache) {
      spendCache.value.totalUsd += cost
      if (cuenta.isGuest) spendCache.value.guestUsd += cost
    }
  }
  // Lo que ya se cerró en filas de respaldo: no se vuelve a cobrar en la fila del principal.
  const delRespaldo = { inputTokens: 0, outputTokens: 0, usado: false }

  // LS240b: la fila de la request se cierra UNA vez (ok o error). Los catch externos de las rutas llaman a `fail` por las dudas
  // (una excepción entre la reserva y el cierre dejaba la fila en «pending» para siempre) sin pisar un cierre que ya pasó.
  let cerrada = false
  return {
    ok: true,
    viewer,
    actor,
    finish: async (usage) => {
      if (cerrada) return
      // El flag va antes del await (sin carreras) y se suelta si la escritura
      // lanza: así un `fail()` posterior todavía puede cerrar la fila.
      cerrada = true
      try {
        if (delRespaldo.usado) {
          const entrada = Math.max(0, (usage?.inputTokens ?? 0) - delRespaldo.inputTokens)
          const salida = Math.max(0, (usage?.outputTokens ?? 0) - delRespaldo.outputTokens)
          if (entrada === 0 && salida === 0) {
            await failAiUsage(usageId)
            return
          }
          usage = { inputTokens: entrada, outputTokens: salida, totalTokens: entrada + salida }
        }
        const cost = await finishAiUsage(usageId, { model, usage })
        sumarAlGasto(cost)
      } catch (e) {
        cerrada = false
        throw e
      }
    },
    fail: async (usage) => {
      if (cerrada) return
      cerrada = true
      try {
        let gasto = usage
        if (gasto && delRespaldo.usado) {
          // Lo que ya cerraron las filas del respaldo no se cuenta dos veces (igual que en `finish`).
          const entrada = Math.max(0, (gasto.inputTokens ?? 0) - delRespaldo.inputTokens)
          const salida = Math.max(0, (gasto.outputTokens ?? 0) - delRespaldo.outputTokens)
          gasto = { inputTokens: entrada, outputTokens: salida, totalTokens: entrada + salida }
        }
        if (gasto) {
          await failAiUsage(usageId, { model, usage: gasto })
          sumarAlGasto(gasto.inputTokens != null && gasto.outputTokens != null ? estimateCostUsd(model, gasto.inputTokens, gasto.outputTokens) : null)
        } else await failAiUsage(usageId)
      } catch (e) {
        cerrada = false
        throw e
      }
    },
    anotarGeneracion: async (cuentas) => {
      await anotarGeneracion(usageId, cuentas)
    },
    alRespaldo: async (info) => {
      delRespaldo.usado = true
      // Si la cuenta se borró con la llamada en curso, el respaldo sigue sin fila.
      const id = await startAiUsage({ userId: cuenta.id, isGuest: cuenta.isGuest, bucket, model: info.a, materiaId: options.materiaId }).catch(() => null)
      return async ({ ok, usage }) => {
        if (!ok) return failAiUsage(id)
        delRespaldo.inputTokens += usage?.inputTokens ?? 0
        delRespaldo.outputTokens += usage?.outputTokens ?? 0
        sumarAlGasto(await finishAiUsage(id, { model: info.a, usage }))
      }
    },
  }
}
