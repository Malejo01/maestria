import { generateObject } from 'ai'
import { z } from 'zod'
import { modeloPara, type AlRespaldo } from '@/lib/modelos-ia'
import { usoDelError, type AiSdkUsage } from '@/lib/ai-usage'
import { divisionFiel } from '@/lib/temas-granulares'
import { MINIMO_PARA_DIVIDIR_MS } from '@/lib/lectura-programa'
import { captureRouteFailure } from '@/lib/observability'

/**
 * D1 · La IA divide un párrafo que no se pudo partir con certeza en los
 * conceptos que enumera, copiando sus palabras. Se acepta sólo si la división
 * sale del párrafo (`divisionFiel`); si no, o si falla, el tema queda como
 * vino. A lo sumo 5 párrafos por programa.
 */
const divisionSchema = z.object({ temas: z.array(z.string().min(2)).min(2).max(15) })

export async function dividirParrafosConIA(
  parrafos: string[],
  alRespaldo?: AlRespaldo,
  /** LS240b · `hasta`: el instante (ms) en que ya no hay tiempo; con menos de `MINIMO_PARA_DIVIDIR_MS` por delante no se abre otra llamada. */
  plazo?: { hasta: number; ahora?: () => number },
): Promise<{ divisiones: Map<string, string[]>; usos: (AiSdkUsage | undefined)[] }> {
  const divisiones = new Map<string, string[]>()
  const usos: (AiSdkUsage | undefined)[] = []
  let avisado = false
  for (const parrafo of parrafos.slice(0, 5)) {
    // La división es un extra: sin ella el tema queda como vino. Si no hay tiempo, se corta acá (el pedido tiene que salir antes de `maxDuration`).
    const restante = plazo ? plazo.hasta - (plazo.ahora ?? Date.now)() : Infinity
    if (restante < MINIMO_PARA_DIVIDIR_MS) break
    try {
      const { object, usage } = await generateObject({
        model: modeloPara('dividir_parrafo', { alRespaldo }).modelo,
        schema: divisionSchema,
        schemaName: 'division',
        system: 'Divides un parrafo de un programa de materia en los conceptos que enumera. No resumes ni agregas nada.',
        prompt: `Dividi este parrafo en los temas que enumera, cada uno de hasta 90 caracteres, copiando las palabras del parrafo (sin agregar conceptos):

${parrafo}`,
        temperature: 0,
        maxOutputTokens: 800,
        abortSignal: AbortSignal.timeout(Math.min(20_000, restante)),
      })
      usos.push(usage)
      const temas = object.temas.map((t) => t.trim()).filter(Boolean)
      if (divisionFiel(parrafo, temas)) divisiones.set(parrafo.replace(/\s+/g, ' ').trim(), temas)
    } catch (error) {
      // LS414: una llamada que falló con uso en el error (corte por `length`) también gastó.
      const usoDelFallo = usoDelError(error)
      if (usoDelFallo) usos.push(usoDelFallo)
      // Sin división: el tema queda como vino (el docente lo puede separar a mano, D2). LS318: la falla de la IA se avisa.
      // Una sola vez por llamada: si la IA está caída fallan los cinco párrafos y alcanza con un aviso.
      if (!avisado) {
        avisado = true
        captureRouteFailure(error, { endpoint: 'lib/dividir-parrafo-server', operation: 'dividir_tema', uso: 'dividir_parrafo' })
      }
    }
  }
  return { divisiones, usos }
}

