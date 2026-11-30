import { generateObject } from 'ai'
import { z } from 'zod'
import { getEducationContext } from '@/lib/education-context'
import { sumUsage, type AiSdkUsage } from '@/lib/ai-usage'
import { modeloPara, type AlRespaldo } from '@/lib/modelos-ia'
import { NOTACION_DEL_ALUMNO } from '@/lib/notacion-matematica'
import { correctaEnTexto } from '@/lib/tipos-moodle'
import { limpiarPista, mandaAMaterialQueNoExiste, pistaRevelaLaRespuesta } from '@/lib/pista'
import type { Question } from '@/lib/types'

/**
 * Ronda X · X1 — Pensar la pista con la IA. Se mira antes de devolverla: si
 * dice la respuesta, se pide otra una vez; si la segunda también la dice,
 * `null` (no hay pista). La usan la ruta y scripts/qa/medir-pistas.ts.
 */
const esquema = z.object({ pista: z.string() })

/** Encabezado del pedido de reintento. Lo comparten el prompt y el simulador de scripts/qa/medir-pistas-por-nivel.ts. */
export const MARCA_REINTENTO = 'La pista anterior no servía'
const OPCIONES = { google: { thinkingConfig: { thinkingBudget: 0 } } }

function laRespuesta(q: Question): string {
  switch (q.type) {
    case 'multiple_choice':
      return q.options[q.correctAnswer] ?? ''
    case 'true_false':
      return q.correctAnswer ? 'Verdadero' : 'Falso'
    case 'numeric':
      return String(q.correctAnswer)
    case 'short_answer':
      return q.acceptedAnswers.join(' / ')
    default:
      return correctaEnTexto(q) ?? ''
  }
}

function opcionesEnTexto(q: Question): string {
  if ('options' in q && Array.isArray(q.options)) return `\nOPCIONES: ${q.options.join(' | ')}`
  return ''
}

export async function pensarPista(params: {
  question: Question
  nivel?: string
  grado?: string
  materia?: string
  onUsage?: (u: AiSdkUsage | undefined) => void
  alRespaldo?: AlRespaldo
}): Promise<string | null> {
  const q = params.question
  const edu = getEducationContext(params.nivel, params.grado, params.materia || 'la materia')
  const pedir = (masEstricta: boolean) =>
    generateObject({
      model: modeloPara('pista', { alRespaldo: params.alRespaldo }).modelo,
      schema: esquema,
      temperature: 0.4,
      maxOutputTokens: 800,
      providerOptions: OPCIONES,
      system: `${edu.rolDocente}.
Le das a un alumno UNA pista para una pregunta que todavía no respondió. La pista orienta: recuerda el concepto que hace falta, sugiere el primer paso o una pregunta guía que obligue a razonar. Una o dos oraciones cortas, en castellano rioplatense con voseo, sin signos de exclamación de apertura y sin emojis ni banderas.

Lo que una pista NO es. Si la pista cumple cualquiera de estas, está mal:
- Nombra la respuesta, o un sinónimo, una traducción, una etimología o el nombre en otro idioma.
- Describe la respuesta con un dato que la identifica sola (un rasgo único, un número de orden, un superlativo, una máxima o un nombre técnico que sólo le corresponde a ella).
- Señala una opción: por su texto, su letra, su posición o su parecido con el enunciado, o descarta otras opciones.
- Da un dato que, junto con la pregunta, deja una única respuesta posible sin que el alumno tenga que pensar.
- Da el resultado de una cuenta o de un paso que ya es la respuesta, o reduce el problema a UNA sola operación cuyo resultado es la respuesta («pensá qué número por 7 da 91»).
- Dice un número en palabras o como ordinal cuando ese número es la respuesta («el noveno», «tres docenas»).
- Menciona materiales, apuntes, carpetas, listas, esquemas, líneas de tiempo o clases que no conocés: no sabés qué vio ese alumno, así que no inventes dónde lo estudió.
- En una pregunta de memoria (la respuesta es un nombre propio, un lugar o un término) describe rasgos que identifican la respuesta: quién hizo el experimento famoso, qué atraviesa o qué rodea, qué escuela o teoría fundó, cómo se arma la palabra. Orientá el camino: a qué tema pertenece, cómo descartar opciones, con qué otra cosa se relaciona en el programa.
Una pista buena devuelve el trabajo al alumno: recuerda el concepto, propone una estrategia o formula una pregunta para hacerse.

Ejemplos (otra materia, sólo para que entiendas el criterio):
- Pregunta «¿Cuál es el resultado de 6 × 7?». Mala: «Es uno más que 41.» Buena: «Probá con la tabla del 6 o con 6 × 5 y sumale dos veces 6.»
- Pregunta «¿Quién escribió el Martín Fierro?». Mala: «Su apellido empieza con H, como el de un famoso gaucho.» Buena: «Pensá en el género gauchesco y en qué autor argentino del siglo XIX lo hizo famoso.»
- Pregunta «¿Qué gas necesitan las plantas para la fotosíntesis?». Mala: «Es el que exhalamos y su fórmula tiene un carbono.» Buena: «Recordá qué entra por las hojas y qué sale como oxígeno.»
${edu.registroLinguistico}

${NOTACION_DEL_ALUMNO}`,
      prompt: `PREGUNTA: ${q.question}${opcionesEnTexto(q)}

LA RESPUESTA (sólo para que sepas qué NO decir): ${laRespuesta(q)}
${masEstricta ? `\n${MARCA_REINTENTO}` + ' (regalaba la respuesta o mandaba a material de clase que no conocés). Esta vez no menciones la respuesta de ninguna forma: ni la palabra, ni el número, ni un sinónimo, ni una descripción que la identifique, ni una opción por su letra o posición; y no menciones apuntes, carpetas, cuadernos, listas ni nada que se haya visto en clase.' : ''}
Escribí la pista.`,
    })

  let usage: AiSdkUsage | undefined
  try {
    const primera = await pedir(false)
    usage = primera.usage
    let pista = limpiarPista(primera.object.pista)
    // Una pista sirve si no regala la respuesta ni manda a material de clase que la app no conoce.
    const sirve = (p: string) => p.length > 0 && !pistaRevelaLaRespuesta(p, q) && !mandaAMaterialQueNoExiste(p)
    if (!sirve(pista)) {
      const segunda = await pedir(true)
      usage = sumUsage(usage, segunda.usage)
      pista = limpiarPista(segunda.object.pista)
    }
    return sirve(pista) ? pista : null
  } finally {
    params.onUsage?.(usage)
  }
}
