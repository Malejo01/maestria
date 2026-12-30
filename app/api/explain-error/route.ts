import { generateText, streamText } from 'ai'
import {
  buildExplainErrorPrompt,
  getEducationContext,
  quitarEmojis,
  resolverNivelYGrado,
} from '@/lib/education-context'
import { getSession } from '@/lib/auth-session'
import { cerrarComoFallida, guardAiCall } from '@/lib/ai-guard'
import { modeloPara } from '@/lib/modelos-ia'
import { leerCuerpoJson, pedidoIlegible } from '@/lib/cuerpo-json'
import { sumUsage, usoDelError, type AiSdkUsage } from '@/lib/ai-usage'
import { datosDeLaDevolucion, pideStreaming } from './devolucion'
import { LARGOS_DEL_PEDIDO, textoDentroDelLargo } from '@/lib/datos-del-pedido'
import { ERRORES_API } from '@/lib/textos'
export async function POST(req: Request) {
  const cuerpoLeido = await leerCuerpoJson(req)
  if (!cuerpoLeido) return pedidoIlegible()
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
  } = cuerpoLeido

  if (questionType === 'short_answer') {
    return Response.json({ error: ERRORES_API.paraEsteTipoDePreguntaTodavia }, { status: 400 })
  }

  // L68-1: sin la pregunta, al modelo le llegaba «undefined».
  if (typeof question !== 'string' || question.trim() === '') {
    return Response.json({ error: ERRORES_API.pedidoIlegible }, { status: 400 })
  }

  if (typeof selectedText !== 'string' || typeof correctText !== 'string') {
    return Response.json({ error: ERRORES_API.faltanLaRespuestaElegidaYLa }, { status: 400 })
  }

  // LS280: la ruta es abierta (el invitado también pide la explicación) y todo esto lo manda el cliente: lo que no
  // cabe no viaja al modelo. Se corta ANTES del guard para no abrir una fila de uso por un pedido que no es de verdad.
  if (
    selectedText.length > LARGOS_DEL_PEDIDO.enunciado ||
    correctText.length > LARGOS_DEL_PEDIDO.enunciado ||
    !textoDentroDelLargo(question, LARGOS_DEL_PEDIDO.enunciado) ||
    !textoDentroDelLargo(topic, LARGOS_DEL_PEDIDO.tema) ||
    !textoDentroDelLargo(subject, LARGOS_DEL_PEDIDO.tema) ||
    !textoDentroDelLargo(pedagogyContext, LARGOS_DEL_PEDIDO.contexto) ||
    !textoDentroDelLargo(rawNivel, LARGOS_DEL_PEDIDO.nivelOGrado) ||
    !textoDentroDelLargo(rawGrado, LARGOS_DEL_PEDIDO.nivelOGrado)
  ) {
    return Response.json({ error: ERRORES_API.pedidoIlegible }, { status: 400 })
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

  const guard = await guardAiCall({ bucket: 'feedback', nivel, uso: 'explicar_error', avisaSinSesion: true })
  if (!guard.ok) return guard.response

  // LS246b · Entre el guard y la llamada al modelo no puede quedar nada fuera de un `try`: si `modeloPara` lanza
  // (un uso con Claude sin clave) la fila de uso quedaba `pending`. Se marca como fallida y el error sigue su curso.
  let eduCtx: ReturnType<typeof getEducationContext>
  let pedido: Parameters<typeof generateText>[0]
  try {
    eduCtx = getEducationContext(nivel, grado, subject || 'la materia')

    pedido = {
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
  } catch (error) {
    await guard.fail()
    throw error
  }

  // AM2: con `Accept: text/plain` (o `?stream=1`) la devolución sale a medida que se escribe.
  // El cliente saca el tipo de confusión y el apunte del texto entero (`datosDeLaDevolucion`).
  if (pideStreaming(req)) {
    const resultado = streamText({
      ...pedido,
      // El uso se anota al terminar el stream; si falla, la fila queda como fallida.
      onFinish: async ({ usage }) => {
        // LS259: si el cierre lanza, la fila igual se marca (fail no pisa un cierre ya hecho). El error se
        // traga A PROPÓSITO: el stream ya se le mandó al cliente y que el SDK reciba un error acá no ayuda a nadie.
        try {
          await guard.finish(usage)
        } catch {
          await cerrarComoFallida(guard)
        }
      },
      onError: async ({ error }) => {
        // LS414: si el error trae lo que gastó el modelo, queda anotado.
        await guard.fail(usoDelError(error))
      },
      // Si el alumno corta (cierra el modal, cambia de pregunta), la fila no queda en «pending»:
      // se cierra con lo que alcanzó a usar el modelo, o como fallida si no hay nada.
      abortSignal: req.signal,
      onAbort: async ({ steps }) => {
        const usado = sumUsage(...(steps ?? []).map((s) => s.usage as AiSdkUsage | undefined))
        // LS259: igual que en onFinish, el error de cierre se traga A PROPÓSITO después de marcar la fila:
        // el alumno ya cortó y no hay a quién avisarle.
        try {
          if ((usado.inputTokens ?? 0) + (usado.outputTokens ?? 0) > 0) await guard.finish(usado)
          else await guard.fail()
        } catch {
          await cerrarComoFallida(guard)
        }
      },
    })

    // Primario conserva los emojis: el stream sale tal cual.
    if (eduCtx.permiteEmojis) return resultado.toTextStreamResponse()

    // El resto, sin emojis aunque el modelo los escriba: se limpia el acumulado y se manda lo nuevo.
    // Un emoji partido entre dos pedazos (media pareja de sustitutos) espera al pedazo siguiente.
    const codificador = new TextEncoder()
    const iterador = resultado.textStream[Symbol.asyncIterator]()
    let cancelado = false
    const cuerpo = new ReadableStream<Uint8Array>({
      async start(controlador) {
        let acumulado = ''
        let enviado = 0
        // Sobre un stream cancelado, enqueue/close/error lanzan: se ignoran.
        const enviar = (texto: string) => {
          if (cancelado) return
          try { controlador.enqueue(codificador.encode(texto)) } catch { cancelado = true }
        }
        try {
          for (;;) {
            const { done, value: pedazo } = await iterador.next()
            if (done || cancelado) break
            acumulado += pedazo
            const listo = /[\uD800-\uDBFF]$/.test(acumulado) ? acumulado.slice(0, -1) : acumulado
            const limpio = quitarEmojis(listo)
            if (limpio.length > enviado) {
              enviar(limpio.slice(enviado))
              enviado = limpio.length
            }
          }
          if (cancelado) return
          const final = quitarEmojis(acumulado)
          if (final.length > enviado) enviar(final.slice(enviado))
          try { controlador.close() } catch { /* ya cerrado o cancelado */ }
        } catch (error) {
          if (cancelado) return
          try { controlador.error(error) } catch { /* ya cancelado */ }
        }
      },
      // El cliente cortó: se deja de leer y se suelta el iterador (el modelo se corta con `req.signal`).
      async cancel() {
        cancelado = true
        await iterador.return?.(undefined).catch(() => undefined)
      },
    })
    return new Response(cuerpo, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-cache, no-transform' } })
  }

  // `.catch` en vez de try/catch: sólo hace falta marcar la fila como fallida
  // y dejar que el error siga su curso.
  const generation = await generateText(pedido).catch(async (error) => {
    await guard.fail(usoDelError(error))
    throw error
  })

  // El prompt ya pide que no haya emojis fuera de Primario; esto lo garantiza
  // aunque el modelo no obedezca.
  const text = eduCtx.permiteEmojis ? generation.text : quitarEmojis(generation.text)
  try {
    await guard.finish(generation.usage)
  } catch (error) {
    // LS259: la respuesta de hoy no cambia (el error sigue su curso), pero la fila no queda «pending».
    await cerrarComoFallida(guard)
    throw error
  }

  // Extraer sección 1 y sección 4 para guardar apunte / diagnóstico
  const { misconceptionType, tipText } = datosDeLaDevolucion(text)

  return Response.json({
    explanation: text,
    misconceptionType,
    tipText,
  })
}
