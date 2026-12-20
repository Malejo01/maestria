/**
 * Tanda AS · AS0 — El verificador de claves.
 *
 * Antes de mostrarle una pregunta a la profe, otro modelo (el mismo, con otra
 * tarea) hace dos cosas en paralelo:
 *
 *  1. resolver a ciegas: ve el enunciado y las opciones, sin clave ni
 *     explicación, y dice qué respuesta le da;
 *  2. coherencia: ve la clave y la explicación y dice si la explicación
 *     sostiene esa clave Y si el enunciado, las opciones o la explicación
 *     afirman algo falso (AX3: datos o fechas incorrectos, clasificaciones
 *     mal hechas). Sigue siendo una sola llamada.
 *
 * Si (1) no coincide con la clave o (2) dice que no, la pregunta es «mal».
 * Nunca bloquea: un timeout o un error es «sin_verificar» y la pregunta pasa
 * con esa marca. Sólo tienen clave única `multiple_choice`, `true_false` y
 * `numeric`; el resto es «no_aplica».
 *
 * La llamada al modelo se inyecta (`llamar`) para probar sin red.
 */
import { generateObject, type LanguageModel } from 'ai'
import { z } from 'zod'
import { usoDelError, type AiSdkUsage } from '@/lib/ai-usage'
import { materiaConRevisionDeContenido } from '@/lib/education-context'
import { opcionesDeEsfuerzo, type EsfuerzoIA } from '@/lib/modelos-ia'

export type EstadoDeVerificacion = 'ok' | 'mal' | 'sin_verificar' | 'no_aplica'

/**
 * CB0 · Qué llamada marcó «mal», o si venció. `ciego`: la respuesta a ciegas no coincidió con la clave;
 * `coherencia`: la explicación no sostiene la clave; `vencido`: «sin verificar» porque una llamada llegó al plazo.
 * `null`: bien, no aplica, o «sin verificar» por otra razón (falló, se cortó, no se pudo leer).
 * Es sólo para medir: no cambia qué se descarta ni qué se repone.
 */
export type CausaDeVerificacion = 'ciego' | 'coherencia' | 'vencido' | null

export interface ResultadoDeVerificacion {
  estado: EstadoDeVerificacion
  motivo?: string
  /** CB0: la causa corta del veredicto (ver `CausaDeVerificacion`). Ausente en los resultados anteriores a CB0. */
  causa?: CausaDeVerificacion
  /** Lo que respondió el verificador a ciegas (para el informe y para depurar). */
  respuestaDelVerificador?: string
  /** Lo que gastaron las dos llamadas (para medir). */
  usage?: AiSdkUsage
}

export const TIPOS_VERIFICABLES = ['multiple_choice', 'true_false', 'numeric'] as const

/** Plazo por defecto de la llamada a ciegas: pasado eso, la pregunta sale «sin verificar». */
export const PLAZO_DE_VERIFICACION_MS = 4000

/** AX3: la coherencia que revisa contenido tarda más; tiene este múltiplo del plazo (6 s con el de 4 s). */
export const FACTOR_PLAZO_COHERENCIA_CON_CONTENIDO = 1.5

/** El plazo de la coherencia: el de siempre, o el ampliado cuando revisa contenido. */
export function plazoDeCoherenciaMs(timeoutMs: number = PLAZO_DE_VERIFICACION_MS, conContenido = false): number {
  return conContenido ? Math.round(timeoutMs * FACTOR_PLAZO_COHERENCIA_CON_CONTENIDO) : timeoutMs
}

export function esVerificable(pregunta: { type?: string } | null | undefined): boolean {
  return !!pregunta && (TIPOS_VERIFICABLES as readonly string[]).includes(String(pregunta.type))
}

// ─── Qué le pedimos al modelo ────────────────────────────────────────────────

export const esquemaResolver = z.object({
  respuesta: z.string().describe('Letra de la opción, verdadero/falso, o el número, según se pida'),
  justificacion: z.string().describe('Una línea con el porqué'),
})
export const esquemaCoherencia = z.object({
  sostiene: z.boolean().describe('true si la explicación sostiene que la respuesta marcada es la correcta (y, si se pidió revisar el contenido, no hay una afirmación falsa). Marcá false sólo si estás seguro del error'),
  motivo: z.string().describe('Una línea corta (máximo 20 palabras) con qué es lo falso o por qué no sostiene'),
})

export type TareaDeVerificacion = 'resolver' | 'coherencia'

export interface PedidoDeLlamada {
  tarea: TareaDeVerificacion
  sistema: string
  prompt: string
  signal: AbortSignal
}
export interface RespuestaDeLlamada {
  objeto: unknown
  usage?: AiSdkUsage
}
/** Una llamada al modelo. Lanza si falla. */
export type Llamar = (pedido: PedidoDeLlamada) => Promise<RespuestaDeLlamada>

const LETRAS = 'ABCDEFGHIJ'

type Verificable = {
  type?: string
  question?: string
  explanation?: string
  options?: unknown
  correctAnswer?: unknown
  tolerance?: unknown
}

function opcionesDe(p: Verificable): string[] {
  return Array.isArray(p.options) ? p.options.map((o) => String(o)) : []
}

const SISTEMA_RESOLVER =
  'Sos un docente que resuelve ejercicios con mucho cuidado. Te paso una pregunta de un cuestionario SIN su respuesta. ' +
  'Resolvela vos, haciendo las cuentas o el razonamiento completos. No des por buena ninguna opción: si ninguna coincide con tu resultado, respondé «ninguna». ' +
  'Contestá en el formato pedido y con una justificación de una sola línea.'

const SISTEMA_COHERENCIA_BASE =
  'Sos un docente que revisa cuestionarios. Te paso una pregunta con la respuesta que figura como correcta y la explicación que la acompaña. ' +
  'Decidí si la explicación sostiene esa respuesta: que los pasos sean correctos y que lleguen a esa respuesta, sin contradecirla. ' +
  'Si la explicación llega a otro resultado, o tiene un error de cuenta o de razonamiento, la respuesta es no. Una justificación de una sola línea.'

/** La coherencia de siempre (matemática y el resto de las materias). */
export const SISTEMA_COHERENCIA = SISTEMA_COHERENCIA_BASE

/** AX3: además revisa el contenido. Sólo en Lengua, Historia, Biología y Física (`materiaConRevisionDeContenido`). */
export const SISTEMA_COHERENCIA_CON_CONTENIDO =
  SISTEMA_COHERENCIA_BASE.replace(' Una justificación de una sola línea.', '') +
  ' Revisá además el CONTENIDO de todo el texto (enunciado, opciones y explicación): si alguna afirmación es falsa o inexacta (un dato, una fecha, un hecho histórico o científico, ' +
  'una cita atribuida a alguien, una regla o una clasificación gramatical mal hecha, como decir que una palabra es aguda o esdrújula cuando no lo es), la respuesta es no, aunque la clave esté bien. ' +
  'Para clasificar palabras, separalas en sílabas y ubicá la tónica antes de decidir. Marcá error sólo si estás seguro de que algo es falso: ante la duda razonable, no lo marques. ' +
  'En "motivo", una línea corta (máximo 20 palabras) que diga qué es lo falso.'

/** Los dos prompts de una pregunta: a ciegas (sin clave ni explicación) y de coherencia (con ambas). */
export function promptsDeVerificacion(p: Verificable, conContenido = false): { resolver: string; coherencia: string } {
  const enunciado = String(p.question ?? '')
  const explicacion = String(p.explanation ?? '')
  const cierre = conContenido
    ? '¿La explicación sostiene esa respuesta y todo lo que está escrito (enunciado, opciones y explicación) es verdadero?'
    : '¿La explicación sostiene esa respuesta?'
  if (p.type === 'multiple_choice') {
    const ops = opcionesDe(p)
    const lista = ops.map((o, i) => `${LETRAS[i] ?? i + 1}) ${o}`).join('\n')
    const marcada = typeof p.correctAnswer === 'number' ? ops[p.correctAnswer] : undefined
    const letra = typeof p.correctAnswer === 'number' ? (LETRAS[p.correctAnswer] ?? String(p.correctAnswer + 1)) : '?'
    return {
      resolver: `Pregunta:\n${enunciado}\n\nOpciones:\n${lista}\n\nRespondé en "respuesta" sólo con la letra de la opción correcta (A, B, C…) o «ninguna».`,
      coherencia: `Pregunta:\n${enunciado}\n\nOpciones:\n${lista}\n\nRespuesta marcada como correcta: ${letra}) ${marcada ?? ''}\n\nExplicación:\n${explicacion}\n\n${cierre}`,
    }
  }
  if (p.type === 'true_false') {
    const clave = p.correctAnswer === true ? 'Verdadero' : 'Falso'
    return {
      resolver: `Afirmación:\n${enunciado}\n\nRespondé en "respuesta" sólo «verdadero» o «falso».`,
      coherencia: `Afirmación:\n${enunciado}\n\nRespuesta marcada como correcta: ${clave}\n\nExplicación:\n${explicacion}\n\n${cierre}`,
    }
  }
  const tol = Number(p.tolerance) > 0 ? ` (tolerancia ${p.tolerance})` : ''
  return {
    resolver: `Pregunta:\n${enunciado}\n\nRespondé en "respuesta" sólo con el número, en decimal (por ejemplo 0.75 o -3), sin unidades ni texto.`,
    coherencia: `Pregunta:\n${enunciado}\n\nRespuesta marcada como correcta: ${String(p.correctAnswer)}${tol}\n\nExplicación:\n${explicacion}\n\n${cierre}`,
  }
}

// ─── Leer la respuesta a ciegas ──────────────────────────────────────────────

/** Un número escrito como lo escribiría un modelo: `-3`, `−3`, `1,5`, `3/4`, `2.5e3`, `2,5 × 10^3`. */
export function leerNumero(texto: string): number | null {
  let t = String(texto).trim().replace(/[\u2212\u2013\u2014]/g, '-').replace(/\s+/g, ' ')
  if (!t) return null
  const cientifica = t.match(/^(-?\d+(?:[.,]\d+)?)\s*(?:[x×*·]|\\times|\\cdot)\s*10\s*\^\s*\{?\s*(-?\d+)\s*\}?/iu)
  if (cientifica) {
    const base = Number(cientifica[1].replace(',', '.'))
    const v = base * Math.pow(10, Number(cientifica[2]))
    return Number.isFinite(v) ? v : null
  }
  const fraccion = t.match(/^(-?\d+(?:[.,]\d+)?)\s*\/\s*(-?\d+(?:[.,]\d+)?)/u)
  if (fraccion) {
    const num = Number(fraccion[1].replace(',', '.'))
    const den = Number(fraccion[2].replace(',', '.'))
    return den !== 0 && Number.isFinite(num / den) ? num / den : null
  }
  t = t.replace(/^[^\d-]*/u, '')
  const simple = t.match(/^-?\d+(?:[.,]\d+)?(?:e-?\d+)?/iu)
  if (!simple) return null
  const v = Number(simple[0].replace(',', '.'))
  return Number.isFinite(v) ? v : null
}

/**
 * ¿Dos números son «el mismo» para un cuestionario? Usa la tolerancia de la pregunta; si no hay, dos enteros
 * tienen que ser iguales (226 y 225 no son lo mismo) y con decimales vale un 0,5 % (redondeos).
 */
export function numerosCoinciden(clave: number, respuesta: number, tolerancia?: unknown): boolean {
  const tol = Number(tolerancia)
  if (!(tol > 0) && Number.isInteger(clave) && Number.isInteger(respuesta)) return clave === respuesta
  const margen = Math.max(tol > 0 ? tol : 0, Math.abs(clave) * 0.005, 1e-6)
  return Math.abs(clave - respuesta) <= margen
}

/** ¿La respuesta a ciegas coincide con la clave? `null` si no se pudo leer. */
function coincide(p: Verificable, respuesta: string): { coincide: boolean; leida: string } | null {
  const r = respuesta.trim()
  if (p.type === 'multiple_choice') {
    if (/^ninguna/iu.test(r)) return { coincide: false, leida: 'ninguna' }
    const m = r.match(/^\(?\s*([A-Za-z])\s*[).:]?(?:\s|$)/u)
    if (!m) return null
    const indice = LETRAS.indexOf(m[1].toUpperCase())
    if (indice < 0 || indice >= opcionesDe(p).length) return null
    return { coincide: indice === p.correctAnswer, leida: `${LETRAS[indice]}) ${opcionesDe(p)[indice]}` }
  }
  if (p.type === 'true_false') {
    const t = r.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    const valor = /^(verdadero|verdadera|true|v)(?![\p{L}\d_])/u.test(t) ? true : /^(falso|falsa|false|f)(?![\p{L}\d_])/u.test(t) ? false : null
    if (valor === null) return null
    return { coincide: valor === p.correctAnswer, leida: valor ? 'Verdadero' : 'Falso' }
  }
  const n = leerNumero(r)
  if (n === null || typeof p.correctAnswer !== 'number') return null
  return { coincide: numerosCoinciden(p.correctAnswer, n, p.tolerance), leida: String(n) }
}

// ─── La llamada de verdad ────────────────────────────────────────────────────

/** La llamada por defecto: `generateObject` con el esquema de la tarea. */
export function llamadaConModelo(modelo: LanguageModel, esfuerzo?: EsfuerzoIA): Llamar {
  return async ({ tarea, sistema, prompt, signal }) => {
    const { object, usage } = await generateObject({
      model: modelo,
      schema: tarea === 'resolver' ? esquemaResolver : esquemaCoherencia,
      system: sistema,
      prompt,
      maxOutputTokens: 600,
      abortSignal: signal,
      ...(esfuerzo ? { providerOptions: { anthropic: opcionesDeEsfuerzo(esfuerzo) } as never } : {}),
    })
    return { objeto: object, usage }
  }
}

export interface OpcionesDeVerificacion {
  modelo?: LanguageModel
  esfuerzo?: EsfuerzoIA
  /** Plazo de la llamada a ciegas. */
  timeoutMs?: number
  /** Plazo de la coherencia (por defecto el de `plazoDeCoherenciaMs`). */
  plazoCoherenciaMs?: number
  /** La materia de la pregunta: en Lengua, Historia, Biología y Física la coherencia también revisa el contenido. */
  materia?: string
  signal?: AbortSignal
  /** Para probar sin red. Sin esto se llama a `modelo`. */
  llamar?: Llamar
  /** Se llama una vez por llamada al modelo (para anotarla en `ai_usage_log`), salga bien o mal. */
  alUso?: (info: { ok: boolean; usage?: AiSdkUsage }) => void
}

/**
 * OJO con el costo: si el plazo vence, `alUso` se llama con `ok: false` y SIN tokens (la llamada sigue o se
 * cancela sin que sepamos cuánto gastó). El uso del verificador queda subregistrado en `ai_usage_log`.
 */
type Intento<T> = { ok: true; objeto: T; usage?: AiSdkUsage } | { ok: false; vencido?: boolean }

/**
 * Verifica una pregunta. Nunca lanza: lo que sea que falle es `sin_verificar`.
 */
export async function verificarPregunta(pregunta: Verificable, opciones: OpcionesDeVerificacion = {}): Promise<ResultadoDeVerificacion> {
  if (!esVerificable(pregunta)) return { estado: 'no_aplica', causa: null }
  const llamar = opciones.llamar ?? (opciones.modelo ? llamadaConModelo(opciones.modelo, opciones.esfuerzo) : null)
  if (!llamar) return { estado: 'sin_verificar', motivo: 'sin modelo', causa: null }

  // AX3: cada llamada con su plazo y su corte. Si la coherencia revisa contenido, tarda más y tiene un plazo ampliado
  // (`FACTOR_PLAZO_COHERENCIA_CON_CONTENIDO`). Las dos salen a la vez: la pregunta espera como máximo el de la coherencia.
  const conContenido = !!opciones.materia && materiaConRevisionDeContenido(opciones.materia)
  const plazos: Record<TareaDeVerificacion, number> = {
    resolver: opciones.timeoutMs ?? PLAZO_DE_VERIFICACION_MS,
    coherencia: opciones.plazoCoherenciaMs ?? plazoDeCoherenciaMs(opciones.timeoutMs, conContenido),
  }
  const cortes: Record<TareaDeVerificacion, AbortController> = { resolver: new AbortController(), coherencia: new AbortController() }
  const alAbortar = () => {
    cortes.resolver.abort()
    cortes.coherencia.abort()
  }
  if (opciones.signal?.aborted) return { estado: 'sin_verificar', motivo: 'cortado', causa: null }
  opciones.signal?.addEventListener('abort', alAbortar, { once: true })
  const relojes: ReturnType<typeof setTimeout>[] = []
  const vencidos = {} as Record<TareaDeVerificacion, Promise<'vencido'>>
  for (const tarea of ['resolver', 'coherencia'] as const) {
    vencidos[tarea] = new Promise<'vencido'>((resolve) => {
      relojes.push(
        setTimeout(() => {
          cortes[tarea].abort()
          resolve('vencido')
        }, plazos[tarea]),
      )
    })
  }

  const prompts = promptsDeVerificacion(pregunta, conContenido)
  const intentar = async <T>(tarea: TareaDeVerificacion, sistema: string, prompt: string, esquema: z.ZodType<T>): Promise<Intento<T>> => {
    try {
      const carrera = await Promise.race([llamar({ tarea, sistema, prompt, signal: cortes[tarea].signal }), vencidos[tarea]])
      if (carrera === 'vencido') {
        opciones.alUso?.({ ok: false })
        return { ok: false, vencido: true }
      }
      const leido = esquema.safeParse(carrera.objeto)
      opciones.alUso?.({ ok: leido.success, usage: carrera.usage })
      return leido.success ? { ok: true, objeto: leido.data, usage: carrera.usage } : { ok: false }
    } catch (error) {
      // LS414: una llamada que falló con uso en el error (corte por `length`) también gastó.
      opciones.alUso?.({ ok: false, usage: usoDelError(error) })
      return { ok: false }
    }
  }

  try {
    const [ciego, coherente] = await Promise.all([
      intentar('resolver', SISTEMA_RESOLVER, prompts.resolver, esquemaResolver),
      intentar('coherencia', conContenido ? SISTEMA_COHERENCIA_CON_CONTENIDO : SISTEMA_COHERENCIA, prompts.coherencia, esquemaCoherencia),
    ])
    const usage: AiSdkUsage = {
      inputTokens: (ciego.ok ? ciego.usage?.inputTokens ?? 0 : 0) + (coherente.ok ? coherente.usage?.inputTokens ?? 0 : 0),
      outputTokens: (ciego.ok ? ciego.usage?.outputTokens ?? 0 : 0) + (coherente.ok ? coherente.usage?.outputTokens ?? 0 : 0),
    }

    const lectura = ciego.ok ? coincide(pregunta, ciego.objeto.respuesta) : null
    if (ciego.ok && lectura && !lectura.coincide) {
      return { estado: 'mal', motivo: `a ciegas dio otra respuesta: ${ciego.objeto.justificacion}`, respuestaDelVerificador: lectura.leida, usage, causa: 'ciego' }
    }
    if (coherente.ok && !coherente.objeto.sostiene) {
      return { estado: 'mal', motivo: conContenido ? `la explicación no sostiene la clave o tiene un error de contenido: ${coherente.objeto.motivo}` : `la explicación no sostiene la clave: ${coherente.objeto.motivo}`, respuestaDelVerificador: lectura?.leida, usage, causa: 'coherencia' }
    }
    if (ciego.ok && lectura && coherente.ok) return { estado: 'ok', respuestaDelVerificador: lectura.leida, usage, causa: null }
    return { estado: 'sin_verificar', motivo: !ciego.ok || !coherente.ok ? 'una llamada falló o venció' : 'no se pudo leer la respuesta', respuestaDelVerificador: lectura?.leida, usage, causa: (!ciego.ok && ciego.vencido) || (!coherente.ok && coherente.vencido) ? 'vencido' : null }
  } finally {
    for (const r of relojes) clearTimeout(r)
    opciones.signal?.removeEventListener('abort', alAbortar)
  }
}
