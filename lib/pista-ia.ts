import { generateObject } from 'ai'
import { z } from 'zod'
import { getEducationContext } from '@/lib/education-context'
import { sumUsage, type AiSdkUsage } from '@/lib/ai-usage'
import { modeloPara, type AlRespaldo } from '@/lib/modelos-ia'
import { NOTACION_DEL_ALUMNO } from '@/lib/notacion-matematica'
import { correctaEnTexto } from '@/lib/tipos-moodle'
import { esDePuroRecuerdo, limpiarPista, mandaAMaterialQueNoExiste, pistaDeEstrategia, pistaRevelaLaRespuesta } from '@/lib/pista'
import type { Question } from '@/lib/types'

/**
 * Ronda X · X1 — Pensar la pista con la IA. La usan la ruta y los scripts de scripts/qa.
 *
 * AM2: la pista llega entera (no se muestra en streaming) porque se chequea antes.
 *  1. En V/F y en opción múltiple de puro recuerdo (`esDePuroRecuerdo`) el prompt es de estrategia:
 *     enseña cómo pensar, no da contenido.
 *  2. Lo pensado pasa por el chequeo local (`pistaRevelaLaRespuesta`) y por el de Haiku
 *     (`{ regala, motivo }`, tope de 2 s). Si regala se rehace UNA vez, pasándole el motivo.
 *  3. Si vuelve a regalar, o el chequeo falla o tarda más de 2 s, va la pista de estrategia
 *     determinística (sin IA, `pistaDeEstrategia`). El chequeo nunca bloquea.
 */
const esquema = z.object({ pista: z.string() })
const esquemaChequeo = z.object({ regala: z.boolean(), motivo: z.string() })

/** Encabezado del pedido de reintento (único mecanismo de reintento). Lo comparte el simulador de scripts/qa. */
export const MARCA_REINTENTO = 'La pista anterior no servía'
/** Lo que espera el chequeo antes de rendirse y mostrar la pista de estrategia. */
export const TOPE_CHEQUEO_MS = 2000
const OPCIONES = { google: { thinkingConfig: { thinkingBudget: 0 } } }

const MODO_ESTRATEGIA = `
ESTA PREGUNTA ES DE PURO RECUERDO (verdadero/falso o un dato de memoria). Acá la pista NO da contenido: ni un dato del tema, ni un rasgo de la respuesta, ni una descripción. Enseña CÓMO PENSAR: una técnica que sirva para cualquier pregunta parecida. Por ejemplo: fijarse si la frase generaliza (todo, siempre, nunca) y buscar un caso que la confirme o la contradiga, sin inclinarse a verdadero ni a falso, descartar primero las opciones que se sabe que no van, buscar la que no encaja con el resto, preguntarse en qué tema lo vio. Una o dos oraciones.`

export interface MedidaDePista {
  /** Lo que tarda la primera pista, sin chequeo: lo que costaba antes de AM2. */
  primeraPistaMs: number
  totalMs: number
  rehizo: boolean
  /** Se mostró la pista de estrategia sin IA. */
  deterministica: boolean
  chequeoFallo: boolean
  /** El prompt fue el de estrategia (V/F o recuerdo). */
  deEstrategia: boolean
}

/** El chequeo de Haiku: ¿esta pista regala la respuesta? Nunca bloquea: ante cualquier falla, `null`. */
async function chequear(
  pista: string,
  q: Question,
  params: { alRespaldo?: AlRespaldo; topeMs: number },
): Promise<{ regala: boolean; motivo: string; usage?: AiSdkUsage } | null> {
  const control = new AbortController()
  const temporizador = setTimeout(() => control.abort(), params.topeMs)
  try {
    const llamada = generateObject({
      model: modeloPara('pista', { alRespaldo: params.alRespaldo }).modelo,
      schema: esquemaChequeo,
      temperature: 0,
      maxOutputTokens: 200,
      abortSignal: control.signal,
      providerOptions: OPCIONES,
      system: `Sos un revisor de pistas escolares. Decidís si una pista REGALA la respuesta. Regala si: nombra la respuesta o un sinónimo, traducción o equivalente; la describe con un rasgo que la identifica sola; señala una opción (por texto, letra, posición o descartando las otras); da un dato que junto con la pregunta deja una única respuesta posible; da el resultado de un paso que ya es la respuesta; o en verdadero/falso afirma si es verdadera o falsa. NO regala si sólo orienta el método: una técnica para pensar, una pregunta guía general, el concepto sin identificar la respuesta. Respondé con regala (true/false) y un motivo de una oración, en castellano rioplatense.`,
      prompt: `PREGUNTA: ${q.question}${opcionesEnTexto(q)}\nRESPUESTA CORRECTA: ${laRespuesta(q)}\nPISTA: ${pista}`,
    })
    // Si el modelo ignora la señal, igual no se espera de más.
    llamada.catch(() => undefined)
    const vencida = new Promise<null>((resolve) => control.signal.addEventListener('abort', () => resolve(null)))
    const r = await Promise.race([llamada, vencida])
    if (!r) return null
    return { regala: r.object.regala, motivo: r.object.motivo, usage: r.usage }
  } catch {
    return null
  } finally {
    clearTimeout(temporizador)
  }
}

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
  /** Para los tests: cuánto espera el chequeo (por defecto `TOPE_CHEQUEO_MS`). */
  topeChequeoMs?: number
  /** Para scripts/qa/medir-pistas-am2.ts: tiempos y qué camino tomó. */
  onMedida?: (m: MedidaDePista) => void
}): Promise<string | null> {
  const q = params.question
  const edu = getEducationContext(params.nivel, params.grado, params.materia || 'la materia')
  const deEstrategia = esDePuroRecuerdo(q)
  /** `motivo`: por qué no servía la anterior; si viene, es el reintento. */
  const pedir = (motivo?: string) =>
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
${deEstrategia ? MODO_ESTRATEGIA : ''}
${NOTACION_DEL_ALUMNO}`,
      prompt: `PREGUNTA: ${q.question}${opcionesEnTexto(q)}

LA RESPUESTA (sólo para que sepas qué NO decir): ${laRespuesta(q)}
${motivo !== undefined ? `\n${MARCA_REINTENTO}` + ` (${motivo || 'regalaba la respuesta o mandaba a material de clase que no conocés'}). Esta vez no menciones la respuesta de ninguna forma: ni la palabra, ni el número, ni un sinónimo, ni una descripción que la identifique, ni una opción por su letra o posición; y no menciones apuntes, carpetas, cuadernos, listas ni nada que se haya visto en clase.` : ''}
Escribí la pista.`,
    })

  let usage: AiSdkUsage | undefined
  try {
    const topeMs = params.topeChequeoMs ?? TOPE_CHEQUEO_MS
    const deEstrategiaSinIa = () => pistaDeEstrategia(q)
    /** Por qué no sirve, o `null` si sirve (o si el chequeo no llegó: `undefined`). */
    const juzgar = async (pista: string): Promise<string | null | undefined> => {
      // Lo que el chequeo local ya descarta no gasta la llamada de Haiku.
      if (pista.length === 0) return 'la pista salió vacía'
      if (pistaRevelaLaRespuesta(pista, q)) return 'dice la respuesta o señala una opción'
      if (mandaAMaterialQueNoExiste(pista)) return 'manda a material de clase que no conocés'
      const c = await chequear(pista, q, { alRespaldo: params.alRespaldo, topeMs })
      if (!c) return undefined
      usage = sumUsage(usage, c.usage)
      return c.regala ? c.motivo || 'regalaba la respuesta' : null
    }

    const inicio = Date.now()
    const medida: MedidaDePista = { primeraPistaMs: 0, totalMs: 0, rehizo: false, deterministica: false, chequeoFallo: false, deEstrategia }
    const terminar = (pista: string, deterministica = false) => {
      medida.deterministica = deterministica
      medida.totalMs = Date.now() - inicio
      params.onMedida?.(medida)
      return pista
    }

    const primera = await pedir()
    medida.primeraPistaMs = Date.now() - inicio
    usage = primera.usage
    let pista = limpiarPista(primera.object.pista)
    let veredicto = await juzgar(pista)
    if (veredicto === undefined) {
      medida.chequeoFallo = true
      return terminar(deEstrategiaSinIa(), true)
    }
    if (veredicto === null) return terminar(pista)

    medida.rehizo = true
    const segunda = await pedir(veredicto)
    usage = sumUsage(usage, segunda.usage)
    pista = limpiarPista(segunda.object.pista)
    veredicto = await juzgar(pista)
    if (veredicto === null) return terminar(pista)
    medida.chequeoFallo = veredicto === undefined
    return terminar(deEstrategiaSinIa(), true)
  } finally {
    params.onUsage?.(usage)
  }
}
