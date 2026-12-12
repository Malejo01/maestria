import { errorParaLog } from '@/lib/log-seguro'
import { generateObject } from 'ai'
import { modeloPara, type AlRespaldo } from '@/lib/modelos-ia'
import { usoDelError, type AiSdkUsage } from '@/lib/ai-usage'
import { esFalloDelProveedor } from '@/lib/fallo-del-proveedor'
import { esIaNoDisponibleTipado } from '@/lib/ia-no-disponible-error'
import {
  afirmacionSchema,
  correccionPorRegla,
  objetivoDe,
  opcionMultipleSchema,
  preguntasMarcadas,
  promptDeReescritura,
  verificarReescritura,
  type Objetivo,
  type PropuestaDeCorreccion,
} from '@/lib/corregir-tipos'
import type { Question } from '@/lib/types'
import type { AreaId } from '@/lib/areas'

/**
 * N2 · La parte que llama al modelo. Lo usan el endpoint
 * `POST /api/teacher/quizzes/[id]/corregir-tipos` y el script de lote
 * `scripts/qa/corregir-tipos.ts`. No escribe nada: devuelve propuestas.
 */

/** Pide al modelo UNA reescritura. Inyectable para los tests (modelo simulado). */
export type GenerarReescritura = (objetivo: Objetivo, prompt: string) => Promise<{ object: unknown; usage?: AiSdkUsage }>


/** El mismo modelo del generador, con `generateObject` + Zod. */
export const crearGenerarConGemini = (alRespaldo?: AlRespaldo): GenerarReescritura => async (objetivo, prompt) => {
  const { object, usage } = await generateObject({
    model: modeloPara('corregir_tipos', { alRespaldo }).modelo,
    schema: objetivo === 'afirmacion' ? afirmacionSchema : opcionMultipleSchema,
    schemaName: objetivo === 'afirmacion' ? 'afirmacion' : 'opcionMultiple',
    prompt,
    maxOutputTokens: 1200,
    temperature: 0.2,
  })
  return { object, usage }
}

export const generarConGemini: GenerarReescritura = crearGenerarConGemini()

/**
 * Una propuesta por pregunta marcada: primero la regla (sin IA), después el
 * modelo. Las llamadas al modelo van de a una (son pocas: 18 en todo
 * producción) para no disparar el límite por minuto del proveedor.
 */
export async function proponerCorrecciones(
  preguntas: readonly Question[],
  generar: GenerarReescritura,
  onUsage?: (usage: AiSdkUsage | undefined) => void,
  /** Ronda T · A4: el área de la materia (sin LaTeX ni cálculo en lo conceptual). */
  area?: AreaId | null,
): Promise<PropuestaDeCorreccion[]> {
  const propuestas: PropuestaDeCorreccion[] = []
  // BA3: si TODAS las llamadas a la IA fallan porque la IA no responde, no se devuelven propuestas vacías con «probá más tarde»: se avisa.
  let llamadas = 0
  let caidas = 0
  let ultimaCaida: unknown = null
  for (const { indice, problema } of preguntasMarcadas(preguntas)) {
    const antes = preguntas[indice]
    const porRegla = correccionPorRegla(antes)
    if (porRegla) {
      propuestas.push({ indice, problema, antes, despues: porRegla, via: 'regla' })
      continue
    }
    const objetivo = objetivoDe(problema)
    if (!objetivo) {
      propuestas.push({ indice, problema, antes, despues: null, via: null, motivo: 'No hay una corrección automática para este caso.' })
      continue
    }
    llamadas++
    try {
      const { object, usage } = await generar(objetivo, promptDeReescritura(antes, objetivo, area))
      onUsage?.(usage)
      const verificada = verificarReescritura(antes, objetivo, object)
      propuestas.push(
        verificada.ok
          ? { indice, problema, antes, despues: verificada.pregunta, via: 'ia' }
          : { indice, problema, antes, despues: null, via: 'ia', motivo: verificada.motivo },
      )
    } catch (error) {
      // LS414: una reescritura que falló con uso (corte por `length`) también gastó.
      const usoDelFallo = usoDelError(error)
      if (usoDelFallo) onUsage?.(usoDelFallo)
      if (esIaNoDisponibleTipado(error) || esFalloDelProveedor(error)) {
        caidas++
        ultimaCaida = error
      }
      console.warn('[corregir-tipos] la IA falló en la pregunta', indice + 1, errorParaLog(error))
      propuestas.push({ indice, problema, antes, despues: null, via: 'ia', motivo: 'La IA no respondió. Probá de nuevo más tarde.' })
    }
  }
  if (llamadas > 0 && caidas === llamadas) throw ultimaCaida
  return propuestas
}
