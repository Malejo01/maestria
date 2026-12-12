/**
 * Un solo lugar para elegir el modelo de IA de cada USO (tanda AH · AH2 y AH3).
 *
 * Hasta acá cada archivo armaba su propio proveedor de Gemini. Ahora todos piden
 * `modeloPara('<uso>')` y de este archivo sale (a) qué modelo es, (b) con qué
 * clave se llama y (c) qué pasa si el proveedor falla.
 *
 * ── Elegir el modelo de un uso ───────────────────────────────────────────────
 * Sin variables, todo queda exactamente como antes: `AI_MODEL` (lib/ai-model.ts)
 * por Google con `GOOGLE_GENERATIVE_AI_API_KEY`. Para cambiar UN uso sin tocar
 * código:
 *
 *   MAESTRIA_MODELO_<USO_EN_MAYUSCULAS>=proveedor/modelo
 *   MAESTRIA_MODELO_PISTA=anthropic/claude-haiku-5-5
 *   MAESTRIA_MODELO_GENERAR_CUESTIONARIO=google/gemini-3.1-flash-lite
 *
 * Los modelos posibles son los de `CATALOGO`, que son los que tienen precio en
 * `MODEL_PRICING_USD_PER_MTOK` (lib/ai-usage.ts): un modelo sin precio haría que
 * el tope de gasto diario lo cobrara con la tarifa de otro. Para sumar uno, se
 * carga su precio y se agrega acá (un test lo exige).
 *
 * ── Proveedor Anthropic ──────────────────────────────────────────────────────
 * Hoy NO hay `ANTHROPIC_API_KEY`; sí `AI_GATEWAY_API_KEY`. Decisión del lead:
 * `anthropic/*` va por el AI Gateway de Vercel (`@ai-sdk/gateway`, que viene con
 * `ai`; el id es `anthropic/<modelo>`). Si algún día aparece `ANTHROPIC_API_KEY`
 * se usa directo con `@ai-sdk/anthropic` y el gateway deja de usarse. Claude
 * Haiku 5.5 rechaza `temperature`/`topP`/`topK` distintos de los de fábrica:
 * para todo modelo de Anthropic se quitan antes de llamar (igual que
 * `haikuReal()` en scripts/qa/comparar-gemini-claude.ts).
 *
 * ── Id que se guarda y que se cobra ──────────────────────────────────────────
 * `id` es el nombre del modelo SIN prefijo (`claude-haiku-5-5`): es lo que va a
 * `ai_usage_log.model` y la clave de `MODEL_PRICING_USD_PER_MTOK`.
 *
 * ── Variable inválida ────────────────────────────────────────────────────────
 * Formato roto, proveedor desconocido, modelo fuera del catálogo o Anthropic sin
 * ninguna clave: se usa lo de siempre (Gemini) y se avisa a Sentry UNA vez por
 * proceso. Nunca se tumba una generación por una variable mal escrita.
 *
 * ── Respaldo (AH3) ───────────────────────────────────────────────────────────
 * Si el modelo principal falla por culpa del proveedor (cuota/429, 5xx, sin
 * crédito, 402, 404 de modelo no disponible, error de red), el MISMO pedido se
 * reintenta una vez con el modelo de respaldo: `MAESTRIA_MODELO_RESPALDO`
 * (`ninguno` lo apaga), y por defecto `anthropic/claude-haiku-5-5` si hay
 * `ANTHROPIC_API_KEY` o `AI_GATEWAY_API_KEY`. Sin clave no hay respaldo y todo
 * es igual que antes. NO dispara respaldo: el abort del usuario, un 400 por
 * prompt inválido, 401/403 (una clave mal puesta tiene que verse, no taparse;
 * salvo el 403 de facturación o cuenta suspendida, que sí cae al respaldo),
 * ni la validación del esquema (ocurre después, en `generateObject`).
 * Quien quiera que el uso quede en `ai_usage_log` con el modelo real pasa
 * `alRespaldo`: `guardAiCall` ya lo ofrece (`guard.alRespaldo`).
 *
 * ── Esfuerzo de Claude (tanda AM · AM0) ──────────────────────────────────────
 * `MAESTRIA_ESFUERZO_<USO_EN_MAYUSCULAS>=ninguno|bajo|medio`, por defecto `ninguno`.
 * Solo aplica cuando el modelo efectivo es de Anthropic (incluido el respaldo a
 * Haiku, que usa el esfuerzo del uso); para Gemini no cambia nada. Se manda por
 * `providerOptions.anthropic`: `ninguno` = `thinking: disabled`; `bajo`/`medio` =
 * `thinking: adaptive` + `effort` low/medium. Un valor inválido vale `ninguno` y
 * avisa a Sentry una vez.
 * OJO: antes de AM0 NO se mandaba nada, y Claude Haiku 5.5 trae el pensamiento
 * adaptativo PRENDIDO con esfuerzo `medium` por defecto: en producción corría en
 * «medio» implícito. Con el defecto `ninguno` ahora se apaga el pensamiento.
 * No usar `budgetTokens` (da 400 en Haiku 5.5).
 *
 * El modelo por defecto de producción NO cambia: lo decide Mauro con AH4.
 */
import { errorParaLog } from '@/lib/log-seguro'
import { createGoogleGenerativeAI } from '@ai-sdk/google'
import { createAnthropic } from '@ai-sdk/anthropic'
import { createGateway } from '@ai-sdk/gateway'
import * as Sentry from '@sentry/nextjs'
import type { LanguageModel } from 'ai'
import { AI_MODEL } from '@/lib/ai-model'
import { esFalloDelProveedor } from '@/lib/fallo-del-proveedor'
import { IaNoDisponibleError } from '@/lib/ia-no-disponible-error'

export const USOS_IA = [
  'generar_cuestionario',
  'corregir',
  'explicar_error',
  'revancha',
  'pista',
  'leer_programa',
  'extraer_programa',
  'guia_programa',
  'ensayo',
  'rubrica_ensayo',
  'corregir_tipos',
  'dividir_parrafo',
  'evaluar_calidad',
  'ayuda',
  /** AS0: el verificador de claves (lib/verificar-pregunta.ts). `ninguno` lo apaga. */
  'verificar_pregunta',
  /** BB1: leer un examen viejo (PDF, Word o foto) y sacar sus preguntas (lib/extraer-preguntas*.ts). */
  'extraer_preguntas',
] as const
export type UsoIA = (typeof USOS_IA)[number]

export type ProveedorIA = 'google' | 'anthropic'

/** Los `proveedor/modelo` aceptables. Cada `modelo` tiene que tener precio (lo fija un test). */
export const CATALOGO: readonly string[] = [
  `google/${AI_MODEL}`,
  'google/gemini-2.5-flash',
  'google/gemini-2.5-flash-lite',
  'anthropic/claude-haiku-5-5',
  'anthropic/claude-sonnet-5-5',
  'anthropic/claude-opus-5',
]

export interface ModeloElegido {
  modelo: LanguageModel
  /** Sin prefijo: lo que va a `ai_usage_log.model` y la clave de la tabla de precios. */
  id: string
  proveedor: ProveedorIA
  /** Id del respaldo si el modelo lo tiene armado (sólo informativo). */
  respaldoId?: string
}

export interface InfoRespaldo {
  de: string
  a: string
  error: unknown
}

/** Lo que devuelve `alRespaldo` para enterarse de cómo terminó la llamada al respaldo (con el uso de tokens si lo hay). */
export type AlTerminarRespaldo = (resultado: { ok: boolean; usage?: { inputTokens?: number; outputTokens?: number } }) => void | Promise<void>
/**
 * Se llama (y se espera) cuando el principal falla y se pasa al respaldo. Puede devolver una función que
 * se llama cuando el respaldo terminó: así quien lleva `ai_usage_log` cierra la fila de ESA llamada.
 * Se asume que las llamadas de una misma request corren de a una (generateQuiz hoy las hace en serie).
 */
export type AlRespaldo = (info: InfoRespaldo) => void | AlTerminarRespaldo | Promise<void | AlTerminarRespaldo>

export interface OpcionesModelo {
  alRespaldo?: AlRespaldo
  /** BO1d: sin modelo de respaldo (el chequeo de la pista: si falla el medido, no juzga otro). */
  sinRespaldo?: boolean
}

type Env = Record<string, string | undefined>
type Via = 'google' | 'gateway' | 'anthropic'

interface Especificacion {
  proveedor: ProveedorIA
  modelo: string
  via: Via
}

// ─── Avisos a Sentry: una vez por proceso ───────────────────────────────────

const avisados = new Set<string>()

function avisarUnaVez(clave: string, mensaje: string): void {
  if (avisados.has(clave)) return
  avisados.add(clave)
  console.warn(`[modelos-ia] ${mensaje}`)
  try {
    Sentry.captureMessage(`[modelos-ia] ${mensaje}`, 'warning')
  } catch {
    // Un fallo del reporte nunca tapa la generación.
  }
}

/** Para tests. */
export function reiniciarAvisosDeModelos(): void {
  avisados.clear()
}

// ─── Resolución de la variable ───────────────────────────────────────────────

const PROPIO = (): Especificacion => ({ proveedor: 'google', modelo: AI_MODEL, via: 'google' })

function viaAnthropic(env: Env): Via | null {
  if (env.ANTHROPIC_API_KEY) return 'anthropic'
  if (env.AI_GATEWAY_API_KEY) return 'gateway'
  return null
}

/** `proveedor/modelo` → especificación, o el motivo por el que no sirve. */
export function parsearModelo(valor: string, env: Env = process.env): { ok: true; spec: Especificacion } | { ok: false; motivo: string } {
  const limpio = valor.trim()
  const corte = limpio.indexOf('/')
  if (corte <= 0 || corte === limpio.length - 1) return { ok: false, motivo: `formato roto «${limpio}» (se espera proveedor/modelo)` }
  const proveedor = limpio.slice(0, corte)
  const modelo = limpio.slice(corte + 1)
  if (proveedor !== 'google' && proveedor !== 'anthropic') return { ok: false, motivo: `proveedor desconocido «${proveedor}»` }
  if (!CATALOGO.includes(`${proveedor}/${modelo}`)) return { ok: false, motivo: `modelo fuera del catálogo «${limpio}» (sin precio cargado)` }
  if (proveedor === 'google') return { ok: true, spec: { proveedor, modelo, via: 'google' } }
  const via = viaAnthropic(env)
  if (!via) return { ok: false, motivo: `«${limpio}» sin ANTHROPIC_API_KEY ni AI_GATEWAY_API_KEY` }
  return { ok: true, spec: { proveedor, modelo, via } }
}

const nombreVariable = (uso: UsoIA) => `MAESTRIA_MODELO_${uso.toUpperCase()}`

// ─── Esfuerzo de Claude ──────────────────────────────────────────────────────

export type EsfuerzoIA = 'ninguno' | 'bajo' | 'medio'
const ESFUERZOS: readonly EsfuerzoIA[] = ['ninguno', 'bajo', 'medio']

/** Esfuerzo configurado para un uso. Inválido o ausente = `ninguno` (y aviso una vez si es inválido). */
export function esfuerzoPara(uso: UsoIA, env: Env = process.env): EsfuerzoIA {
  const nombre = `MAESTRIA_ESFUERZO_${uso.toUpperCase()}`
  const valor = env[nombre]?.trim().toLowerCase()
  if (!valor) return 'ninguno'
  if ((ESFUERZOS as readonly string[]).includes(valor)) return valor as EsfuerzoIA
  avisarUnaVez(nombre, `${nombre} inválida: «${valor}» (se espera ninguno, bajo o medio). Se usa ninguno.`)
  return 'ninguno'
}

/** Lo que va en `providerOptions.anthropic` para un esfuerzo. */
export function opcionesDeEsfuerzo(esfuerzo: EsfuerzoIA): Record<string, unknown> {
  if (esfuerzo === 'bajo') return { thinking: { type: 'adaptive' }, effort: 'low' }
  if (esfuerzo === 'medio') return { thinking: { type: 'adaptive' }, effort: 'medium' }
  return { thinking: { type: 'disabled' } }
}

/** Modelo del evaluador de calidad si no hay variable (tanda AJ). */
export const MODELO_EVALUADOR_POR_DEFECTO = 'claude-opus-5'

export const MENSAJE_SIN_CLAVE_DE_CLAUDE =
  'Falta ANTHROPIC_API_KEY o AI_GATEWAY_API_KEY: el evaluador de calidad es Claude y no hay camino alternativo.\n' +
  '  No se degrada a Gemini a propósito: un modelo que se juzga a sí mismo comparte sus puntos ciegos.'

/** Por dónde se llama a Claude con este entorno, o `null` si no hay ninguna clave. */
export function viaDeClaude(env: Env = process.env): 'anthropic' | 'gateway' | null {
  return viaAnthropic(env) as 'anthropic' | 'gateway' | null
}

/**
 * El modelo del uso `evaluar_calidad`: SIEMPRE Claude. Sin clave de Claude lanza (nunca devuelve Gemini),
 * y una variable inválida o de Google se ignora con aviso y se usa el modelo por defecto.
 */
function especificacionDelEvaluador(env: Env): Especificacion {
  const via = viaAnthropic(env)
  if (!via) throw new Error(MENSAJE_SIN_CLAVE_DE_CLAUDE)
  const nombre = nombreVariable('evaluar_calidad')
  const valor = env[nombre]
  if (valor && valor.trim()) {
    const r = parsearModelo(valor, env)
    if (r.ok && r.spec.proveedor === 'anthropic') return r.spec
    const motivo = r.ok ? 'el evaluador tiene que ser Claude' : r.motivo
    avisarUnaVez(nombre, `${nombre} inválida: ${motivo}. Se usa ${MODELO_EVALUADOR_POR_DEFECTO}.`)
  }
  return { proveedor: 'anthropic', modelo: MODELO_EVALUADOR_POR_DEFECTO, via }
}

/** Id (sin prefijo) y vía del evaluador de calidad. Lanza sin clave de Claude. */
export function evaluadorDeCalidad(env: Env = process.env): { id: string; via: 'anthropic' | 'gateway' } {
  const s = especificacionDelEvaluador(env)
  return { id: s.modelo, via: s.via as 'anthropic' | 'gateway' }
}

const VALORES_APAGADO = ['ninguno', 'ninguna', 'off', 'no']

/** AS0: `MAESTRIA_MODELO_VERIFICAR_PREGUNTA=ninguno` apaga el verificador de claves (la válvula). */
export function verificadorApagado(env: Env = process.env): boolean {
  const valor = env[nombreVariable('verificar_pregunta')]?.trim().toLowerCase()
  return !!valor && VALORES_APAGADO.includes(valor)
}

/** Qué modelo corresponde a un uso, con o sin variable. Sin efectos salvo el aviso a Sentry. */
function especificacionDe(uso: UsoIA, env: Env): Especificacion {
  if (uso === 'evaluar_calidad') return especificacionDelEvaluador(env)
  const nombre = nombreVariable(uso)
  const valor = env[nombre]
  if (!valor || !valor.trim()) return PROPIO()
  // Apagado: no hay modelo que armar; quien llama ya miró `verificadorApagado`. No es una variable inválida.
  if (uso === 'verificar_pregunta' && verificadorApagado(env)) return PROPIO()
  const r = parsearModelo(valor, env)
  if (r.ok) return r.spec
  avisarUnaVez(nombre, `${nombre} inválida: ${r.motivo}. Se usa ${AI_MODEL}.`)
  return PROPIO()
}

function respaldoDe(env: Env): Especificacion | null {
  const valor = env.MAESTRIA_MODELO_RESPALDO?.trim()
  if (valor && ['ninguno', 'ninguna', 'off', 'no'].includes(valor.toLowerCase())) return null
  if (valor) {
    const r = parsearModelo(valor, env)
    if (r.ok) return r.spec
    avisarUnaVez('MAESTRIA_MODELO_RESPALDO', `MAESTRIA_MODELO_RESPALDO inválida: ${r.motivo}. Se usa el respaldo por defecto.`)
  }
  const via = viaAnthropic(env)
  return via ? { proveedor: 'anthropic', modelo: 'claude-haiku-5-5', via } : null
}

/** Sólo el id (sin armar el modelo): lo que el guard anota en `ai_usage_log` al empezar. */
export function idModeloPara(uso: UsoIA, env: Env = process.env): string {
  return especificacionDe(uso, env).modelo
}

// ─── Armado del modelo ───────────────────────────────────────────────────────

function armar(spec: Especificacion, env: Env, uso: UsoIA): LanguageModel {
  if (spec.via === 'google') return createGoogleGenerativeAI({ apiKey: env.GOOGLE_GENERATIVE_AI_API_KEY })(spec.modelo)
  const base =
    spec.via === 'anthropic'
      ? createAnthropic({ apiKey: env.ANTHROPIC_API_KEY })(spec.modelo)
      : createGateway({ apiKey: env.AI_GATEWAY_API_KEY })(`anthropic/${spec.modelo}`)
  return envolver(base as unknown as LanguageModelV3Like, { quitarMuestreo: true, esfuerzo: opcionesDeEsfuerzo(esfuerzoPara(uso, env)) }) as unknown as LanguageModel
}

// Forma mínima del modelo v3 que necesitamos envolver; evita depender del tipo exacto.
interface LanguageModelV3Like {
  specificationVersion: 'v3'
  provider: string
  modelId: string
  supportedUrls: unknown
  doGenerate: (params: ParamsDeLlamada) => PromiseLike<ResultadoDeLlamada>
  doStream: (params: ParamsDeLlamada) => PromiseLike<ResultadoDeLlamada>
}

/** Lo único que miramos de los parámetros; el resto pasa tal cual. */
interface ParamsDeLlamada {
  abortSignal?: AbortSignal
  providerOptions?: Record<string, Record<string, unknown> | undefined>
  [clave: string]: unknown
}

/** Lo único que miramos del resultado (el uso de tokens); el resto pasa tal cual. */
interface ResultadoDeLlamada {
  usage?: { inputTokens?: unknown; outputTokens?: unknown }
  [clave: string]: unknown
}

interface OpcionesEnvoltorio {
  quitarMuestreo?: boolean
  /** `providerOptions.anthropic` a mezclar en cada llamada (solo modelos de Anthropic). */
  esfuerzo?: Record<string, unknown>
  respaldo?: { modelo: LanguageModelV3Like; de: string; a: string; alRespaldo?: AlRespaldo; uso?: string; proveedor?: string }
}

const sinMuestreo = (params: ParamsDeLlamada): ParamsDeLlamada => ({ ...params, temperature: undefined, topP: undefined, topK: undefined })

/**
 * Modelo que delega en `base`, quitando el muestreo si hace falta y pasando al
 * respaldo cuando falla el proveedor. Una vez que pasó al respaldo, esta instancia
 * va directo a él en los reintentos que haga el SDK (maxRetries): el principal no se
 * vuelve a golpear ni se vuelve a anotar el respaldo. Si el respaldo también falla,
 * el error es el suyo. Sólo se cubre la falla al empezar: un corte a mitad de un
 * stream no cae al respaldo (la app hoy no usa streaming). Hecho a mano y no con
 * `wrapLanguageModel` para no depender de que `ai` esté entero (varios tests lo
 * mockean a medias).
 */
function envolver(base: LanguageModelV3Like, op: OpcionesEnvoltorio): LanguageModelV3Like {
  const conEsfuerzo = (p: ParamsDeLlamada): ParamsDeLlamada => {
    if (!op.esfuerzo) return p
    const otras = p?.providerOptions ?? {}
    return { ...p, providerOptions: { ...otras, anthropic: { ...op.esfuerzo, ...(otras.anthropic ?? {}) } } }
  }
  const ajustar = (p: ParamsDeLlamada) => conEsfuerzo(op.quitarMuestreo ? sinMuestreo(p) : p)

  let enRespaldo = false

  const usarRespaldo = async (metodo: 'doGenerate' | 'doStream', params: ParamsDeLlamada, info: InfoRespaldo | null) => {
    const { modelo, alRespaldo } = op.respaldo!
    let alTerminar: AlTerminarRespaldo | void = undefined
    if (info && alRespaldo) {
      try {
        alTerminar = await alRespaldo(info)
      } catch (e) {
        console.error('[modelos-ia] no se pudo anotar el respaldo', errorParaLog(e))
      }
    }
    const avisar = async (r: Parameters<AlTerminarRespaldo>[0]) => {
      if (typeof alTerminar !== 'function') return
      try {
        await alTerminar(r)
      } catch (e) {
        console.error('[modelos-ia] no se pudo cerrar el respaldo', errorParaLog(e))
      }
    }
    try {
      const resultado = await modelo[metodo](params)
      const u = resultado?.usage
      const num = (v: unknown) => (typeof v === 'number' ? v : (v as { total?: number } | undefined)?.total)
      await avisar({ ok: true, usage: u ? { inputTokens: num(u.inputTokens), outputTokens: num(u.outputTokens) } : undefined })
      return resultado
    } catch (error) {
      await avisar({ ok: false })
      // BA3: si el respaldo también falla por culpa del proveedor, fallaron los dos: error tipado (las rutas lo traducen).
      if (esFalloDelProveedor(error) && !params?.abortSignal?.aborted) {
        const { de, a, uso, proveedor } = op.respaldo!
        throw new IaNoDisponibleError({ uso: uso ?? 'desconocido', proveedor: proveedor ?? 'desconocido', modelo: de, respaldo: a, causa: error })
      }
      throw error
    }
  }

  const conRespaldo = async (metodo: 'doGenerate' | 'doStream', params: ParamsDeLlamada) => {
    if (enRespaldo && op.respaldo) return usarRespaldo(metodo, params, null)
    try {
      return await base[metodo](ajustar(params))
    } catch (error) {
      if (!op.respaldo || params?.abortSignal?.aborted || !esFalloDelProveedor(error)) throw error
      enRespaldo = true
      const { de, a } = op.respaldo
      console.warn(`[modelos-ia] ${de} falló (${errorParaLog(error)}); reintento con ${a}`)
      return usarRespaldo(metodo, params, { de, a, error })
    }
  }

  return {
    specificationVersion: 'v3',
    provider: base.provider,
    modelId: base.modelId,
    get supportedUrls() {
      return base.supportedUrls
    },
    doGenerate: (params: ParamsDeLlamada) => conRespaldo('doGenerate', params),
    doStream: (params: ParamsDeLlamada) => conRespaldo('doStream', params),
  }
}

export { esFalloDelProveedor }

/**
 * El modelo de un uso. Sin variables: Gemini de siempre, el objeto del
 * proveedor tal cual (sin envoltorio) salvo que haya respaldo configurado.
 */
export function modeloPara(uso: UsoIA, opciones: OpcionesModelo = {}, env: Env = process.env): ModeloElegido {
  const spec = especificacionDe(uso, env)
  const principal = armar(spec, env, uso)
  // El evaluador no tiene respaldo: caer a otro modelo cambiaría quién juzga sin que el informe lo diga.
  const respaldo = uso === 'evaluar_calidad' || opciones.sinRespaldo ? null : respaldoDe(env)
  const hayRespaldo = respaldo != null && respaldo.modelo !== spec.modelo

  if (!hayRespaldo) return { modelo: principal, id: spec.modelo, proveedor: spec.proveedor }

  // El principal de Google no está envuelto: se envuelve ahora para sumar el respaldo.
  const envuelto = envolver(principal as unknown as LanguageModelV3Like, {
    respaldo: { modelo: armar(respaldo, env, uso) as unknown as LanguageModelV3Like, de: spec.modelo, a: respaldo.modelo, alRespaldo: opciones.alRespaldo, uso, proveedor: spec.proveedor },
  })
  return { modelo: envuelto as unknown as LanguageModel, id: spec.modelo, proveedor: spec.proveedor, respaldoId: respaldo.modelo }
}
