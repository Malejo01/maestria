/**
 * El evaluador: Claude aplicando la rúbrica sobre lo que generó Gemini.
 *
 * Modelo distinto del generador a propósito. Si el mismo modelo genera y juzga,
 * comparte sus puntos ciegos con su propio trabajo y el informe queda ciego
 * exactamente donde importa.
 *
 * El modelo sale del registro (`lib/modelos-ia.ts`, uso `evaluar_calidad`):
 * Claude Opus 5 por defecto (con el que se diseñó la calibración; decisión del lead),
 * `MAESTRIA_MODELO_EVALUAR_CALIDAD=anthropic/<modelo>` o `--model=<modelo>` para cambiarlo,
 * y SIN respaldo y SIN caída a Gemini: sin clave de Claude lanza.
 *
 * Dos caminos según la clave que haya:
 *
 * 1. `ANTHROPIC_API_KEY` → `@anthropic-ai/sdk` directo con `messages.parse()` y
 *    salida estructurada nativa (el schema se garantiza del lado del servidor) y
 *    caché nativa del prefijo.
 * 2. `AI_GATEWAY_API_KEY` → AI SDK `generateObject` por el Gateway, con el mismo
 *    `evaluationSchema` y `cacheControl` por `providerOptions` en el prefijo.
 *
 * El prompt está partido en prefijo estable (rúbrica + persona + currículum) y
 * sufijo volátil (las preguntas). El prefijo se cachea: iterar la rúbrica sobre
 * el mismo fixture lee caché a 0,1× en vez de pagar entrada completa.
 */
import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { generateObject } from 'ai'
import type { Question } from '../../../lib/types'
import type { Persona } from '../../../lib/qa/personas'
import { dimensionsForPersona } from '../../../lib/qa/personas'
import { MODEL_PRICING_USD_PER_MTOK } from '../../../lib/ai-usage'
import {
  CATALOGO,
  MENSAJE_SIN_CLAVE_DE_CLAUDE,
  MODELO_EVALUADOR_POR_DEFECTO,
  evaluadorDeCalidad,
  modeloPara,
  viaDeClaude,
} from '../../../lib/modelos-ia'
import {
  DIMENSION_RUBRICS,
  SEVERITY_ANCHORS,
  evaluationSchema,
  validateFindings,
  type Finding,
  type LlmDimension,
} from '../../../lib/qa/rubric'
import type { GroundTruth } from './curriculum-ground-truth'

/** El de `lib/modelos-ia.ts`. Empezar con uno y bajar o subir después de calibrar. */
export const DEFAULT_EVALUATOR_MODEL = MODELO_EVALUADOR_POR_DEFECTO

export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max'

export interface EvaluateOptions {
  persona: Persona
  materia: string
  groundTruth: GroundTruth
  questions: Question[]
  /** Si viene, pisa el del registro (`--model=`). Con o sin prefijo: `claude-opus-5`. */
  model?: string
  effort?: Effort
}

export interface EvaluationResult {
  findings: Finding[]
  summary: string
  dimensionsEvaluated: LlmDimension[]
  droppedFindings: number
  costUsd: number
  usage: {
    inputTokens: number
    outputTokens: number
    cacheReadTokens: number
    cacheWriteTokens: number
  }
}

/** Lo que un evaluador (real, simulado o externo) expone al orquestador. */
export type Evaluador = (options: EvaluateOptions) => Promise<EvaluationResult>

/** La clave existe pero el proveedor la rechazó (401/403): se frena sin reintentar ni gastar. */
export class ClaveRechazadaError extends Error {
  constructor(detalle: string) {
    super(`El proveedor rechazó la clave de Claude (${detalle}).`)
    this.name = 'ClaveRechazadaError'
  }
}

function esAuth(error: unknown, depth = 0): boolean {
  if (!error || typeof error !== 'object' || depth > 3) return false
  const e = error as { name?: string; message?: string; statusCode?: number; status?: number; cause?: unknown; lastError?: unknown }
  const status = e.statusCode ?? e.status
  if (status === 401 || status === 403) return true
  // El Gateway sin clave (o con una inválida) a veces no trae el código de estado: se lo reconoce por el nombre y el texto.
  if (/Authentication/i.test(String(e.name)) || /unauthenticated|authentication failed|invalid api key|set the AI_GATEWAY_API_KEY/i.test(String(e.message ?? ''))) return true
  return esAuth(e.cause, depth + 1) || esAuth(e.lastError, depth + 1)
}

/**
 * Falla ruidoso si no hay clave de Claude. Sin esto el SDK tira un error de auth
 * genérico en la primera llamada, y cualquier degradación silenciosa acá haría
 * creer que un agente se calibró cuando en realidad nunca corrió.
 */
export function requireApiKey(env: Record<string, string | undefined> = process.env): string {
  const via = viaDeClaude(env)
  if (!via) throw new Error(MENSAJE_SIN_CLAVE_DE_CLAUDE)
  return via === 'anthropic' ? (env.ANTHROPIC_API_KEY as string) : (env.AI_GATEWAY_API_KEY as string)
}

/**
 * `--model=` → `anthropic/<modelo>`, validado contra el catálogo de Claude. Una errata corta la corrida al
 * principio con un mensaje claro, en vez de caer en silencio al modelo por defecto.
 */
export function resolverModeloDelFlag(model: string): string {
  const spec = model.includes('/') ? model : 'anthropic/' + model
  const claude = CATALOGO.filter((m) => m.startsWith('anthropic/'))
  if (!claude.includes(spec)) {
    throw new Error('--model="' + model + '" no es un modelo de Claude del catálogo. Válidos: ' + claude.map((m) => m.slice('anthropic/'.length)).join(', ') + '.')
  }
  return spec
}

/** USD de una llamada. Precios de `lib/ai-usage.ts` (un solo lugar); caché: lectura 0,1× y escritura 1,25×. */
export function estimateCostUsd(model: string, usage: EvaluationResult['usage']): number {
  const pricing =
    MODEL_PRICING_USD_PER_MTOK[model] ??
    // Un modelo sin precio se cobra al más caro conocido del evaluador: mejor sobrestimar que frenar tarde.
    MODEL_PRICING_USD_PER_MTOK['claude-opus-5']
  const cost =
    (usage.inputTokens / 1_000_000) * pricing.input +
    (usage.cacheReadTokens / 1_000_000) * pricing.input * 0.1 +
    (usage.cacheWriteTokens / 1_000_000) * pricing.input * 1.25 +
    (usage.outputTokens / 1_000_000) * pricing.output

  return Math.round(cost * 1_000_000) / 1_000_000
}

/** Prefijo estable: no depende de las preguntas, así que se cachea. */
export function buildSystemPrompt(
  persona: Persona,
  materia: string,
  groundTruth: GroundTruth
): string {
  const dimensions = dimensionsForPersona(persona)
  const rubrics = dimensions.map((dimension) => DIMENSION_RUBRICS[dimension]).join('\n\n')

  return `Sos un evaluador de calidad pedagógica. NO generás preguntas: juzgás las que te pasan.

${persona.expertRubric}

CONTEXTO DE LA EVALUACIÓN
- Nivel: ${persona.nivel}
- Grado/Año: ${persona.grado}
- Materia: ${materia}${persona.carrera ? `\n- Carrera: ${persona.carrera}` : ''}

${groundTruth.text}

DIMENSIONES A EVALUAR (exactamente estas ${dimensions.length}, ninguna más)

${rubrics}

${SEVERITY_ANCHORS}

CÓMO REPORTAR
- Un finding por defecto concreto en una pregunta concreta. Si no podés nombrar el defecto en
  una línea, no hay defecto: no lo reportes.
- "Podría ser mejor" no es un finding. "Se acortaría" no es un finding.
- Una pregunta sin defectos no genera ningún finding. El silencio es una respuesta válida y
  esperada: un informe que marca todo se ignora, y un informe ignorado no sirve para nada.
- questionIndex es 0-based sobre la lista que te paso, en el orden en que te la paso.
- justification: una sola oración, concreta, citando lo que está mal.
- summary: 2 a 4 oraciones sobre el conjunto. Si hay un patrón que se repite entre preguntas,
  nombralo — es más útil que la suma de los findings individuales.
- No evalúes ortografía ni LaTeX: eso lo revisa un chequeo determinista aparte.`
}

/** Sufijo volátil: las preguntas concretas de esta corrida. */
export function buildUserPrompt(questions: Question[]): string {
  const serialized = questions
    .map((question, index) => {
      const lines = [`[${index}] tipo: ${question.type}`, `enunciado: ${question.question}`]

      if (question.type === 'multiple_choice') {
        question.options.forEach((option, optionIndex) => {
          const marker = optionIndex === question.correctAnswer ? ' ← marcada como CORRECTA' : ''
          lines.push(`  opción ${optionIndex}: ${option}${marker}`)
        })
      } else if (question.type === 'short_answer') {
        lines.push(`respuestas aceptadas: ${JSON.stringify(question.acceptedAnswers)}`)
      } else if (question.type === 'true_false') {
        lines.push(`respuesta correcta: ${question.correctAnswer}`)
      } else if (question.type === 'numeric') {
        lines.push(
          `respuesta correcta: ${question.correctAnswer}${question.tolerance != null ? ` (tolerancia ${question.tolerance})` : ' (sin tolerancia)'}`
        )
      }

      if (question.explanation) lines.push(`explicación al alumno: ${question.explanation}`)
      return lines.join('\n')
    })
    .join('\n\n')

  return `Evaluá estas ${questions.length} preguntas.\n\n${serialized}`
}

/**
 * Uso de `generateObject` (AI SDK 6) → el desglose que cobra `estimateCostUsd`. En el SDK, `inputTokens` es el
 * total (incluye caché): se separa para no cobrar dos veces lo que se leyó de caché.
 */
export function usageDelSdk(
  usage:
    | {
        inputTokens?: number
        outputTokens?: number
        inputTokenDetails?: { noCacheTokens?: number; cacheReadTokens?: number; cacheWriteTokens?: number }
        cachedInputTokens?: number
      }
    | undefined
): EvaluationResult['usage'] {
  const total = usage?.inputTokens ?? 0
  const cacheRead = usage?.inputTokenDetails?.cacheReadTokens ?? usage?.cachedInputTokens ?? 0
  const cacheWrite = usage?.inputTokenDetails?.cacheWriteTokens ?? 0
  const noCache = usage?.inputTokenDetails?.noCacheTokens ?? Math.max(0, total - cacheRead - cacheWrite)
  return {
    inputTokens: noCache,
    outputTokens: usage?.outputTokens ?? 0,
    cacheReadTokens: cacheRead,
    cacheWriteTokens: cacheWrite,
  }
}

export async function evaluate(options: EvaluateOptions): Promise<EvaluationResult> {
  const env: Record<string, string | undefined> = { ...process.env }
  if (options.model) {
    env.MAESTRIA_MODELO_EVALUAR_CALIDAD = resolverModeloDelFlag(options.model)
  }
  // Lanza sin clave de Claude: nunca hay evaluación con otro modelo.
  const { id: model, via } = evaluadorDeCalidad(env)
  const dimensions = dimensionsForPersona(options.persona)
  const system = buildSystemPrompt(options.persona, options.materia, options.groundTruth)
  const prompt = buildUserPrompt(options.questions)

  let parsed: { findings: Omit<Finding, 'source'>[]; summary: string }
  let usage: EvaluationResult['usage']

  try {
    if (via === 'anthropic') {
      const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY })
      const response = await client.messages.parse({
        model,
        max_tokens: 16000,
        system: [
          {
            type: 'text',
            text: system,
            // El prefijo no cambia entre preguntas ni entre iteraciones de la misma
            // rúbrica: es exactamente lo que conviene cachear.
            cache_control: { type: 'ephemeral' },
          },
        ],
        messages: [{ role: 'user', content: prompt }],
        output_config: {
          format: zodOutputFormat(evaluationSchema),
          effort: options.effort ?? 'high',
        },
      })
      if (!response.parsed_output) {
        throw new Error(
          `El evaluador no devolvió una respuesta que valide contra el schema (stop_reason: ${response.stop_reason}).`
        )
      }
      parsed = response.parsed_output
      usage = {
        inputTokens: response.usage.input_tokens ?? 0,
        outputTokens: response.usage.output_tokens ?? 0,
        cacheReadTokens: response.usage.cache_read_input_tokens ?? 0,
        cacheWriteTokens: response.usage.cache_creation_input_tokens ?? 0,
      }
    } else {
      const modelo = modeloPara('evaluar_calidad', {}, env).modelo
      const result = await generateObject({
        model: modelo,
        schema: evaluationSchema,
        maxOutputTokens: 16000,
        maxRetries: 1,
        messages: [
          {
            role: 'system',
            content: system,
            providerOptions: { anthropic: { cacheControl: { type: 'ephemeral' } } },
          },
          { role: 'user', content: prompt },
        ],
        // El esfuerzo sólo si lo pidieron: por el Gateway no se asume que el modelo lo admita.
        ...(options.effort && ['low', 'medium', 'high'].includes(options.effort)
          ? { providerOptions: { anthropic: { effort: options.effort } } }
          : {}),
      })
      parsed = result.object
      usage = usageDelSdk(result.usage as Parameters<typeof usageDelSdk>[0])
    }
  } catch (error) {
    if (esAuth(error)) throw new ClaveRechazadaError(via === 'gateway' ? 'AI Gateway' : 'Anthropic')
    throw error
  }

  const stamped: Finding[] = parsed.findings.map((finding) => ({ ...finding, source: 'model' as const }))
  const { valid, dropped } = validateFindings(stamped, options.questions.length)

  return {
    findings: valid,
    summary: parsed.summary,
    dimensionsEvaluated: dimensions,
    droppedFindings: dropped.length,
    costUsd: estimateCostUsd(model, usage),
    usage,
  }
}
