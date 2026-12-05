import { generateText, streamText } from 'ai'
import {
  buildExplainErrorPrompt,
  getEducationContext,
  quitarEmojis,
  resolverNivelYGrado,
} from '@/lib/education-context'
import { getSession } from '@/lib/auth-session'
import { guardAiCall } from '@/lib/ai-guard'
import { modeloPara } from '@/lib/modelos-ia'
import { datosDeLaDevolucion, pideStreaming } from './devolucion'

export async function POST(req: Request) {
  const {
    question,
    questionType,
    selectedText,
    correctText,
    topic,
    subject,
    pedagogyContext,
    nivel: rawNivel,
    grado: rawGrado,
  } = await req.json()

  if (questionType === 'short_answer') {
    return Response.json({ error: 'explain-error no soporta preguntas de tipo short_answer todavia.' }, { status: 400 })
  }

  if (typeof selectedText !== 'string' || typeof correctText !== 'string') {
    return Response.json({ error: 'Faltan selectedText/correctText.' }, { status: 400 })
  }

  // De dónde sale el nivel, en orden: lo que manda el cuestionario (el grupo),
  // el contexto del programa, y recién al final el perfil del alumno. Mi
  // progreso no manda ninguno de los dos primeros: sin el perfil, todo lo que
  // se explicaba desde ahí salía con el nivel por defecto.
  const session = await getSession()
  const { nivel, grado } = resolverNivelYGrado({
    nivel: rawNivel,
    grado: rawGrado,
    pedagogyContext,
    perfil: session?.user ? { nivel: session.user.nivel, grado: session.user.grado } : null,
  })

  const guard = await guardAiCall({ bucket: 'feedback', nivel, uso: 'explicar_error' })
  if (!guard.ok) return guard.response

  const eduCtx = getEducationContext(nivel, grado, subject || 'la materia')

  const pedido = {
    model: modeloPara('explicar_error', { alRespaldo: guard.alRespaldo }).modelo,
    messages: [
      {
        role: 'user' as const,
        content: buildExplainErrorPrompt({
          ctx: eduCtx,
          question,
          selectedText,
          correctText,
          topic,
          subject,
          pedagogyContext,
        }),
      },
    ],
    maxOutputTokens: 4000,
    temperature: 0.5,
  }

  // AM2: con `Accept: text/plain` (o `?stream=1`) la devolución sale a medida que se escribe.
  // El cliente saca el tipo de confusión y el apunte del texto entero (`datosDeLaDevolucion`).
  if (pideStreaming(req)) {
    const resultado = streamText({
      ...pedido,
      // El uso se anota al terminar el stream; si falla, la fila queda como fallida.
      onFinish: async ({ usage }) => {
        await guard.finish(usage)
      },
      onError: async () => {
        await guard.fail()
      },
    })

    // Primario conserva los emojis: el stream sale tal cual.
    if (eduCtx.permiteEmojis) return resultado.toTextStreamResponse()

    // El resto, sin emojis aunque el modelo los escriba: se limpia el acumulado y se manda lo nuevo.
    // Un emoji partido entre dos pedazos (media pareja de sustitutos) espera al pedazo siguiente.
    const codificador = new TextEncoder()
    const cuerpo = new ReadableStream<Uint8Array>({
      async start(controlador) {
        let acumulado = ''
        let enviado = 0
        try {
          for await (const pedazo of resultado.textStream) {
            acumulado += pedazo
            const listo = /[\uD800-\uDBFF]$/.test(acumulado) ? acumulado.slice(0, -1) : acumulado
            const limpio = quitarEmojis(listo)
            if (limpio.length > enviado) {
              controlador.enqueue(codificador.encode(limpio.slice(enviado)))
              enviado = limpio.length
            }
          }
          const final = quitarEmojis(acumulado)
          if (final.length > enviado) controlador.enqueue(codificador.encode(final.slice(enviado)))
          controlador.close()
        } catch (error) {
          controlador.error(error)
        }
      },
    })
    return new Response(cuerpo, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-cache, no-transform' } })
  }

  // `.catch` en vez de try/catch: sólo hace falta marcar la fila como fallida
  // y dejar que el error siga su curso.
  const generation = await generateText(pedido).catch(async (error) => {
    await guard.fail()
    throw error
  })

  // El prompt ya pide que no haya emojis fuera de Primario; esto lo garantiza
  // aunque el modelo no obedezca.
  const text = eduCtx.permiteEmojis ? generation.text : quitarEmojis(generation.text)
  await guard.finish(generation.usage)

  // Extraer sección 1 y sección 4 para guardar apunte / diagnóstico
  const { misconceptionType, tipText } = datosDeLaDevolucion(text)

  return Response.json({
    explanation: text,
    misconceptionType,
    tipText,
  })
}
