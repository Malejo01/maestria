import { ERRORES_DE_RUTA, ERRORES_API } from '@/lib/textos'
import { errorParaLog } from '@/lib/log-seguro'
import { generateObject, generateText, type RepairTextFunction } from 'ai'
import { z } from 'zod'
import { buildEducationSystemPrompt } from '@/lib/education-context'
import { inferirArea } from '@/lib/inferir-area'
import { guardAiCall } from '@/lib/ai-guard'
import { conUsoAunqueFalle, sumUsage, type AiSdkUsage } from '@/lib/ai-usage'
import { captureAiSchemaFailure, captureRouteFailure } from '@/lib/observability'
import { esIaNoDisponible, respuestaIaNoDisponibleParaAlumno } from '@/lib/ia-no-disponible'
import { modeloPara } from '@/lib/modelos-ia'
import { leerCuerpoJson, pedidoIlegible } from '@/lib/cuerpo-json'
import { LARGOS_DEL_PEDIDO, gradoConocido, nivelConocido, opcionesDentroDelLimite, textoDentroDelLargo } from '@/lib/datos-del-pedido'

const singleQuestionSchema = z.object({
  question: z.string(),
  options: z.array(z.string()),
  correctAnswer: z.number(),
  explanation: z.string(),
})

const repairJson: RepairTextFunction = async ({ text }) => {
  const cleaned = text.replace(/```(?:json)?/gi, '').replace(/```/g, '').trim()
  const match = cleaned.match(/\{[\s\S]*\}/)
  return match ? match[0] : null
}

export async function POST(req: Request) {
  // El catch de abajo también atrapa errores previos al guard (body inválido),
  // cuando todavía no hay fila que marcar — de ahí la referencia opcional.
  // LS414: lo que gastó cada llamada, aunque la generación termine mal.
  const usageParts: (AiSdkUsage | undefined)[] = []
  let markFailed: ((usage?: AiSdkUsage) => Promise<void>) | null = null

  try {
    const cuerpoLeido = await leerCuerpoJson(req)
    if (!cuerpoLeido) return pedidoIlegible()
    const {
      question: originalQuestion,
      selectedAnswer,
      correctAnswer,
      options,
      topic,
      topicName,
      subject,
      nivel: nivelCrudo,
      grado: gradoCrudo,
      misconceptionText,
    } = cuerpoLeido

    // LS280: la ruta es abierta y todo lo que trae lo manda el cliente. Lo que no cabe no viaja al modelo, y se
    // corta ANTES del guard (no se abre una fila de uso por un pedido que no es de verdad). Nivel y grado, sólo si son de verdad.
    if (
      !textoDentroDelLargo(originalQuestion, LARGOS_DEL_PEDIDO.enunciado) ||
      !opcionesDentroDelLimite(options) ||
      !textoDentroDelLargo(topic, LARGOS_DEL_PEDIDO.tema) ||
      !textoDentroDelLargo(topicName, LARGOS_DEL_PEDIDO.tema) ||
      !textoDentroDelLargo(subject, LARGOS_DEL_PEDIDO.tema) ||
      !textoDentroDelLargo(misconceptionText, LARGOS_DEL_PEDIDO.contexto)
    ) {
      return Response.json({ error: ERRORES_API.pedidoIlegible }, { status: 400 })
    }
    // LS365: sin una pregunta de verdad no hay revancha que pedirle a la IA (`{}` abría un uso y le mandaba «undefined»).
    if (typeof originalQuestion !== 'string' || originalQuestion.trim() === '') return Response.json({ error: ERRORES_API.pedidoIlegible }, { status: 400 })
    const nivel = nivelConocido(nivelCrudo)
    const grado = gradoConocido(gradoCrudo)

    const guard = await guardAiCall({ bucket: 'feedback', nivel, uso: 'revancha', avisaSinSesion: true })
    if (!guard.ok) return guard.response
    markFailed = guard.fail

    // El camino de fallback vuelve a llamar al modelo, así que el costo son las
    // dos llamadas aunque el límite cuente una sola revancha.

    const educationPrompt = buildEducationSystemPrompt({
      nivel,
      grado,
      materia: subject || 'la materia',
      difficulty: 'intermedio',
      // Ronda T · A4: la estrategia de distractores del área (inferida de la materia).
      area: subject ? inferirArea(subject).area : undefined,
    })

    const selectedText = Array.isArray(options) && selectedAnswer !== undefined ? options[selectedAnswer] : ''
    const correctText = Array.isArray(options) && correctAnswer !== undefined ? options[correctAnswer] : ''

    const systemPrompt = `${educationPrompt}

MODO REVANCHA (DESAFÍO ÚNICO E INMEDIATO):
Tu tarea es generar EXACTAMENTE 1 pregunta de revancha sobre el tema "${topicName || subject}".

CONTEXTO DE LA CONFUSIÓN PREVIA DEL ESTUDIANTE:
- Pregunta anterior: "${originalQuestion || ''}"
- Opción que eligió por error: "${selectedText}"
- Respuesta correcta: "${correctText}"
${misconceptionText ? `- Diagnóstico de la duda: ${misconceptionText}` : ''}

OBJETIVO PEDAGÓGICO:
1. Diseña la nueva pregunta sobre el MISMO concepto pedagógico pero AMBIENTADA EN UN ESCENARIO COMPLETAMENTE DISTINTO (ej: cambiar los objetos, la historia o la situación práctica).
2. La pregunta debe verificar de forma directa si el estudiante superó esa confusión específica.
3. Responde SOLO con un objeto JSON válido con las claves: "question", "options" (exactamente 4 opciones), "correctAnswer" (índice 0-3), "explanation" (explicación breve, cálida y festiva).`

    const userPrompt = `Genera 1 pregunta de revancha para ${subject || 'la materia'} - Tema: ${topicName || topic || 'General'}.`

    try {
      const { object, usage } = await conUsoAunqueFalle(() => generateObject({
        model: modeloPara('revancha', { alRespaldo: guard.alRespaldo }).modelo,
        schema: singleQuestionSchema,
        schemaName: 'revanchaQuestion',
        schemaDescription: 'Una única pregunta de revancha con question, options (4), correctAnswer (0-based) y explanation.',
        experimental_repairText: repairJson,
        system: systemPrompt,
        prompt: userPrompt,
        maxOutputTokens: 2000,
        temperature: 0.4,
      }), (u) => usageParts.push(u))
      usageParts.push(usage)
      await guard.finish(sumUsage(...usageParts))

      return Response.json({
        question: {
          id: `revancha-${Date.now()}`,
          type: 'multiple_choice',
          topic: topic || 'revancha',
          topicName: topicName || subject || 'Revancha',
          question: object.question,
          options: object.options,
          correctAnswer: object.correctAnswer,
          explanation: object.explanation,
        }
      })
    } catch (primaryErr) {
      captureAiSchemaFailure(primaryErr, {
        endpoint: '/api/quiz/revancha',
        fallback: 'generateText',
        nivel,
        subject,
      })
      console.warn('[revancha] Primary parse failed, using generateText fallback:', errorParaLog(primaryErr))
      // LS414: los tokens de la llamada que falló (el SDK los trae en el error) ya quedaron en `usageParts`.
      const { text, usage } = await conUsoAunqueFalle(() => generateText({
        model: modeloPara('revancha', { alRespaldo: guard.alRespaldo }).modelo,
        system: systemPrompt,
        prompt: userPrompt,
        maxOutputTokens: 2000,
        temperature: 0.3,
      }), (u) => usageParts.push(u))
      usageParts.push(usage)

      const cleaned = text.replace(/```(?:json)?/gi, '').replace(/```/g, '').trim()
      const match = cleaned.match(/\{[\s\S]*\}/)
      if (!match) throw new Error('No se pudo estructurar la pregunta de revancha.')

      const parsed = JSON.parse(match[0])
      await guard.finish(sumUsage(...usageParts))
      return Response.json({
        question: {
          id: `revancha-${Date.now()}`,
          type: 'multiple_choice',
          topic: topic || 'revancha',
          topicName: topicName || subject || 'Revancha',
          question: parsed.question,
          options: parsed.options,
          correctAnswer: Number(parsed.correctAnswer),
          explanation: parsed.explanation,
        }
      })
    }
  } catch (error) {
    await markFailed?.(sumUsage(...usageParts))
    captureRouteFailure(error, {
      endpoint: '/api/quiz/revancha',
      status: 500,
      operation: 'generate_revancha',
      uso: 'revancha',
    })
    if (esIaNoDisponible(error)) return respuestaIaNoDisponibleParaAlumno()
    console.error('[POST /api/quiz/revancha] Error:', errorParaLog(error))
    return Response.json({ error: ERRORES_DE_RUTA.revancha }, { status: 500 })
  }
}
