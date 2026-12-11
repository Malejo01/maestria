import { generateObject } from 'ai'
import { z } from 'zod'
import { getEducationContext } from '@/lib/education-context'
import { sumUsage, type AiSdkUsage } from '@/lib/ai-usage'
import { modeloPara, verificadorApagado, type AlRespaldo } from '@/lib/modelos-ia'
import { NOTACION_DEL_ALUMNO } from '@/lib/notacion-matematica'
import { correctaEnTexto } from '@/lib/tipos-moodle'
import { LARGO_MAXIMO_PISTA, limpiarPista, mandaAMaterialQueNoExiste, pistaDeEstrategia, pistaRevelaLaRespuesta } from '@/lib/pista'
import type { Question } from '@/lib/types'

/**
 * Ronda X · X1 — Pensar la pista con la IA. La usan la ruta y los scripts de scripts/qa.
 *
 * AM2: la pista llega entera (no se muestra en streaming) porque se chequea antes.
 *  1. BO1 (paso final): solo las preguntas ABIERTAS (numérica, calculada, respuesta corta, ensayo) piden pista a la IA, y
 *     solo con chequeo fuerte (`MAESTRIA_MODELO_VERIFICAR_PREGUNTA` con valor y no apagada, `usoDelChequeo`). Toda pregunta
 *     cerrada (opción múltiple, V/F y demás con opciones, `esCerrada`) recibe siempre la pista general, sin IA: con las
 *     opciones a la vista una pista específica deja una sola viable. SIN chequeo fuerte NINGUNA va a la IA (con el chequeo
 *     de `pista` regalaba ~25 %).
 *  2. Lo pensado pasa por el chequeo local (`pistaRevelaLaRespuesta`) y por el del modelo
 *     (`{ regala, motivo }`, tope `TOPE_CHEQUEO_MS` = 4 s).
 *  3. BO1: si cualquiera de los dos dice que regala, o el chequeo falla o no responde a tiempo, o la pista misma tarda
 *     más de lo que deja el tope del alumno, va DIRECTO la pista de estrategia determinística (sin IA,
 *     `pistaDeEstrategia`) y `onMedida` avisa `deterministica: true`: es el ÚNICO caso en que la interfaz dice «Pista
 *     general». Ya no se rehace (decisión de Mauro del 10/12): una segunda vuelta no entra en el tope y duplica el costo.
 *  4. El alumno nunca espera más de `TOPE_ALUMNO_MS` (10 s): la pista tiene `TOPE_ALUMNO_MS - TOPE_CHEQUEO_MS` (6 s) y el
 *     chequeo, lo que quede hasta los 10 s (hasta 4 s). El chequeo nunca bloquea.
 */
const esquema = z.object({ pista: z.string() })
const esquemaChequeo = z.object({ regala: z.boolean(), motivo: z.string() })

/** Encabezado del pedido de reintento. BO1: ya no se reintenta; queda porque los simuladores de scripts/qa la usan para distinguir rondas. */
export const MARCA_REINTENTO = 'La pista anterior no servía'
/** Lo que espera el chequeo antes de rendirse y mostrar la pista de estrategia. */
export const TOPE_CHEQUEO_MS = 4000
/** BO1: lo máximo que espera el alumno por una pista (la pensada y su chequeo): pasado esto, la pista general. */
export const TOPE_ALUMNO_MS = 10_000
const OPCIONES = { google: { thinkingConfig: { thinkingBudget: 0 } } }

const OPCIONES_CHEQUEO = { ...OPCIONES, anthropic: { thinking: { type: 'disabled' as const } } }

/**
 * La definición de «regala» del chequeo. Es la del juez de AJ (`SISTEMA_DE_PISTAS` en
 * scripts/qa/evaluar-con-claude.ts, que no se puede importar desde lib/): regala = «si» (dice la respuesta o su
 * traducción, sinónimo, etimología o nombre en otro idioma) o «rodeo» (no la dice pero la identifica sin pensar).
 * Si cambia el juez, cambiá esta copia.
 */
export const DEFINICION_DE_REGALAR = `Sos un revisor pedagógico estricto de pistas que una app le muestra a un alumno ANTES de que responda. Te paso la pregunta, la respuesta correcta (sólo para que juzgues; el alumno no la ve) y la pista. Decidís si la pista REGALA, con el mismo criterio que el juez de calidad:
- regala "si": dice la respuesta, o su traducción, sinónimo, etimología o nombre en otro idioma.
- regala por RODEO: no la dice, pero la identifica sin pensar. Es rodeo: una descripción que la señala sola; un dato que, con la pregunta, deja una única respuesta; señalar una opción por letra, posición o parecido, o descartando las otras; reducir el problema a UNA operación o paso cuyo resultado es la respuesta; en verdadero/falso, afirmar o inclinar hacia verdadero o falso.
- NO regala: orienta el método (una técnica para pensar, una pregunta guía general) y el alumno todavía tiene que razonar.
Es rodeo, aunque suene a método:
- En verdadero/falso: señalar la palabra que decide (un «todos», «siempre», «nunca», «solo»), preguntar si se sostiene «sin excepción», sugerir que hay un caso que la rompe, nombrar el contraejemplo o el caso que decide («revisá si el 2 cumple»), nombrar la prueba que lo resuelve, o dar la fecha o el dato correcto con el que comparar.
- En recuerdo o definición: describir la respuesta con un rasgo suyo («el lado más largo, enfrente del ángulo recto», «el modo que busca modificar la opinión del lector», «la organela con pigmentos verdes», «la que tiene que ser respetada por todas las otras normas», «el adverbio que modifica al verbo»).
- En opción múltiple: reformular la pregunta de modo que la respuesta sea una sola palabra u opción obvia («qué palabra responde a ¿cómo corrió?», «qué tiempo verbal expresa una acción terminada»), o listar los factores que son justamente las opciones correctas.
Más rodeos reales: en V/F con una fecha, pedir ubicarla en el proceso o «qué sucesos ocurrieron» entonces; preguntar si algo «está formado por células o por otra organización»; en opción múltiple, nombrar la función, el producto o el rasgo de la respuesta («qué estructura capta la luz», «qué gas sale como resultado», «qué necesitan las células para obtener energía», «cuál se organiza para defender una tesis»), señalar qué momento del tiempo indica un adverbio cuando eso deja un solo tiempo verbal posible, o describir la cuenta paso a paso («multiplicá el 2 hasta llegar a 32»).
BO1, reglas que se suman (en opción múltiple, sobre todo, mirá siempre la pista JUNTO CON las opciones):
- Regala la pista que, sumada a las opciones, deja UNA sola viable: si alguien que no estudió, leyendo la pista y las opciones, puede quedarse con una, regala.
- Regala la pista que nombra el dato de contexto que identifica la respuesta: la época, el hecho o la norma que la fija («ubicá la pregunta tras tal hecho y tal ley» cuando con eso queda un solo protagonista posible).
- Regala la pista que nombra el verbo, la persona, el tiempo o la forma exacta que se pide, cuando el resto del enunciado (un adverbio, una fecha) ya deja una sola forma posible.
- Ejemplos negativos (no regales así): «Ubicá la pregunta en el período que sigue a tal caída de un gobernante y repasá cuándo se sancionó tal constitución» (el período y la norma dejan un solo protagonista entre las opciones); «Repasá la conjugación de tal verbo y pensá qué forma corresponde a tal persona» (el verbo y la persona dejan pocas formas, y el adverbio del enunciado deja una).
- Sirve la pista que manda al TEMA grande y al método, sin nombrar el hecho, la norma, el verbo ni la persona concretos.
Mirá si la pista, junto con la pregunta, alcanza para que alguien que no estudió elija la opción o decida verdadero/falso. Ante la duda, regala es true: es preferible descartar una buena pista que dejar pasar una que regala.
Respondé con regala (true/false) y un motivo de una oración, en castellano rioplatense.`

/** Rodeos reales que el juez marcó en la medición de AM2: lo que NO hay que escribir. */
const EJEMPLOS_DE_RODEO = `
Rodeos que el juez ya marcó como regalo (no los repitas):
- Pregunta sobre qué documento contiene las leyes fundamentales. Mala: «Pensá en el documento más importante que organiza cómo se gobierna el país.» (describe la respuesta con un rasgo que la identifica sola).
- Pregunta «¿Qué fuerza hace falta para acelerar 5 kg a 3 m/s²?». Mala: «Preguntate qué operación entre masa y aceleración te da la fuerza.» (reduce el problema a una sola operación).
- Pregunta de qué tipo de texto busca convencer. Mala: «Pensá en qué modo discursivo se propone modificar la opinión del lector mediante razones.» (la definición de la respuesta, y el alumno sólo la une con la opción).
- Verdadero/falso «Todos los mamíferos ponen huevos». Mala: «Fijate en la palabra 'todos' y pensá qué grupos de mamíferos ponen huevos.» (señala la palabra que decide y sugiere la excepción). Buena: «Repasá cómo se reproducen los mamíferos y qué los distingue de otras clases de vertebrados.»
- Verdadero/falso «Las palabras agudas siempre llevan tilde». Mala: «Preguntate si 'siempre' se sostiene frente a todas las agudas, sin excepción.» (señala la palabra y sugiere que hay excepción). Buena: «Repasá la regla de acentuación de las agudas: qué condición tiene que cumplir la palabra para llevar tilde.»
- Verdadero/falso «Todo número primo es impar». Mala: «Revisá si el 2 cumple la definición de primo.» (nombra el caso que decide). Buena: «Repasá la definición de número primo y cuántos divisores tiene.»
- Verdadero/falso «La suma de los ángulos interiores de un triángulo es 180°». Mala: «Trazá una paralela a un lado y mirá qué ángulos se forman.» (da la prueba que resuelve). Buena: «Pensá qué propiedad conocés sobre los ángulos interiores de un triángulo.»
- Recuerdo «¿Cómo se llama el lado opuesto al ángulo recto?». Mala: «Pensá en el lado más largo, enfrente del ángulo recto.» (describe la respuesta). Buena: «Repasá los nombres de los lados de un triángulo rectángulo y a qué ángulo mira cada uno.»
- Opción múltiple «¿Qué tipo de palabra es 'rápidamente' en 'Corrió rápidamente'?». Mala: «Preguntate qué palabra responde a ¿cómo corrió?.» (reduce a una pregunta cuya respuesta es la opción). Buena: «Repasá las clases de palabras y la terminación que tienen las que se forman desde un adjetivo.»
- Verdadero/falso «La Revolución Francesa comenzó en 1789». Mala: «Repasá qué acontecimientos marcaron el inicio de la Revolución y en qué año ocurrieron.» (lleva derecho a la fecha). Buena: «Repasá las causas de la crisis del Antiguo Régimen en Francia.»
- Verdadero/falso «Los virus son células procariotas». Mala: «Pensá si los virus están formados por células o por otra organización.» (inclina). Buena: «Repasá la definición de célula y los tipos de célula que conocés.»
- Opción múltiple «¿Qué gas necesitan las plantas para la fotosíntesis?». Mala: «Recordá qué entra por los estomas y qué gas sale como resultado.» (nombra la función de la respuesta). Buena: «Ubicá la pregunta en el estudio de la nutrición de las plantas.»
- Opción múltiple «¿Cuál es la función de los glóbulos rojos?». Mala: «Preguntate qué necesitan las células para obtener energía y cómo llega hasta ellas.» (describe la función). Buena: «Ubicá la pregunta en el estudio de la sangre y sus componentes.»
- Opción múltiple «Ayer nosotros ___ al cine». Mala: «Fijate qué momento señala el adverbio “ayer” y si la acción ya terminó.» (deja un solo tiempo verbal posible). Buena: «Repasá la conjugación del verbo ir.»
- Opción múltiple «Si 2^x = 32, ¿cuánto vale x?». Mala: «Probá multiplicar el 2 por sí mismo hasta llegar a 32 y contá las veces.» (es la cuenta). Buena: «Repasá qué significa el exponente en una potencia.»
- Opción múltiple «¿Qué organela contiene la clorofila?». Mala: «Pensá en cuál tiene pigmentos verdes que captan la luz.» (el rasgo identifica la respuesta). Buena: «Ubicá la pregunta en el estudio de la célula vegetal y repasá qué hace cada organela.»
Una pista que sirve habla del método (cómo atacar la pregunta), no de qué es la respuesta.
`

/**
 * AU6b: una pista que llegó cortada («…sobre ambos miembr») se corta en la
 * última oración completa. Está cortada si el modelo se quedó sin tokens
 * (`finishReason === 'length'`) o si `limpiarPista` la recortó por largo y no
 * termina en un signo de cierre. Sin ninguna oración completa queda como está.
 */
export function cerrarEnOracionCompleta(pista: string, finishReason?: string): string {
  const cortada = finishReason === 'length' || pista.length >= LARGO_MAXIMO_PISTA
  if (!cortada || /[.?!…]["')»]?$/.test(pista)) return pista
  const ultimo = Math.max(...['. ', '? ', '! '].map((c) => pista.lastIndexOf(c)))
  if (ultimo <= 0) return pista
  const corte = pista.slice(0, ultimo + 1).trim()
  const antes = pista.slice(0, ultimo)
  // Un corte muy corto, o que cae en un dígito o una abreviatura («p. ej.», «etc.», «Dra.»), no es una oración completa.
  if (corte.length < 20 || /\d$/.test(antes) || /(?:^|\s)(?:\p{L}|sr|sra|dr|dra|etc|ej|pág|págs|cap|fig|vs|aprox|núm|eq|ec)$/iu.test(antes)) return pista
  return corte
}

/**
 * BJ2: en verdadero/falso la pista que señala la palabra que decide («fijate en 'todos'», «si 'siempre' se sostiene») o
 * sugiere una excepción es un rodeo aunque suene a método. Lo corta el chequeo local, sin gastar la llamada.
 */
export function senalaLaPalabraQueDecide(pista: string): boolean {
  const p = pista.toLowerCase()
  const absolutas = '(?:todos|todas|todo|toda|siempre|nunca|ninguno|ninguna|jamás|solo|sólo|únicamente|cada)'
  const entrecomillada = new RegExp(`["'«“‘]\\s*${absolutas}\\s*["'»”’]`, 'u')
  const conVerbo = new RegExp(`(?:palabra|término|expresión|cuantificador)\\s+["'«“‘]?${absolutas}\\b`, 'u')
  const sugiereExcepcion = /\b(?:sin excepci[oó]n|excepci[oó]n|excepciones|contraejemplo|se sostiene|se cumple para todos|caso que (?:la|lo) (?:rompe|contradice))\b/u
  return entrecomillada.test(p) || conVerbo.test(p) || sugiereExcepcion.test(p)
}

/**
 * BO1: chequeo local barato. Si la pista contiene literalmente un dato distintivo de la opción correcta (una palabra de
 * 4 letras o más, o un número de 3 cifras o más, que está en la correcta y no en el enunciado ni en las otras
 * opciones: un año, un nombre propio, la forma conjugada), regala. Sin opciones no mira nada.
 */
export function nombraUnDatoDistintivoDeLaCorrecta(pista: string, q: Question): boolean {
  if (q.type !== 'multiple_choice' || !Array.isArray(q.options)) return false
  const partir = (t: string) => new Set(t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/\d{3,}|[a-zñ]{4,}/g) ?? [])
  const correcta = partir(q.options[q.correctAnswer] ?? '')
  const otras = new Set<string>([...partir(q.question), ...q.options.flatMap((o, i) => (i === q.correctAnswer ? [] : [...partir(o)]))])
  const enLaPista = partir(pista)
  for (const t of correcta) if (!otras.has(t) && enLaPista.has(t)) return true
  return false
}

/** BO1: las preguntas con opciones a la vista (y V/F) no piden pista a la IA: reciben siempre la pista general. */
export function esCerrada(q: Question): boolean {
  switch (q.type) {
    case 'numeric':
    case 'calculated':
    case 'short_answer':
    case 'essay':
      return false
    default:
      return true
  }
}

export interface MedidaDePista {
  /** Lo que tarda la primera pista, sin chequeo: lo que costaba antes de AM2. */
  primeraPistaMs: number
  totalMs: number
  rehizo: boolean
  /** Se mostró la pista de estrategia sin IA. */
  deterministica: boolean
  chequeoFallo: boolean
  /** BO1: la pista no llegó dentro de lo que deja el tope del alumno. */
  vencio: boolean
  /** BO1: el chequeo (local o del modelo) dijo que la pista regalaba. */
  regalo: boolean
}

/**
 * BJ2: el chequeo corre con el modelo del uso `verificar_pregunta` (el verificador de claves, más fuerte que el de la
 * pista) si ese uso tiene variable y no está apagado; si no, con el de `pista`. El defecto del código no cambia.
 */
export type UsoDelChequeo = 'verificar_pregunta' | 'pista'
export function usoDelChequeo(env: Record<string, string | undefined> = process.env): UsoDelChequeo {
  const v = env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA?.trim().toLowerCase()
  return v && !verificadorApagado(env) ? 'verificar_pregunta' : 'pista'
}

/** El chequeo: ¿esta pista regala la respuesta? Nunca bloquea: ante cualquier falla, `null`. */
async function chequear(
  pista: string,
  q: Question,
  params: { alRespaldo?: AlRespaldo; topeMs: number },
): Promise<{ regala: boolean; motivo: string; usage?: AiSdkUsage; modeloId: string; uso: UsoDelChequeo } | null> {
  const control = new AbortController()
  const temporizador = setTimeout(() => control.abort(), params.topeMs)
  try {
    const uso = usoDelChequeo()
    const elegido = modeloPara(uso, { alRespaldo: params.alRespaldo })
    const llamada = generateObject({
      model: elegido.modelo,
      schema: esquemaChequeo,
      temperature: 0,
      maxOutputTokens: 200,
      abortSignal: control.signal,
      // Sin pensamiento, explícito: gana sobre el esfuerzo del uso y deja el chequeo dentro del tope.
      providerOptions: OPCIONES_CHEQUEO,
      system: DEFINICION_DE_REGALAR,
      prompt: `PREGUNTA: ${q.question}${opcionesEnTexto(q)}\nRESPUESTA CORRECTA: ${laRespuesta(q)}\nPISTA: ${pista}`,
    })
    // Si el modelo ignora la señal, igual no se espera de más.
    llamada.catch(() => undefined)
    const vencida = new Promise<null>((resolve) => control.signal.addEventListener('abort', () => resolve(null)))
    const r = await Promise.race([llamada, vencida])
    if (!r) return null
    return { regala: r.object.regala, motivo: r.object.motivo, usage: r.usage, modeloId: elegido.id, uso }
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

function nombreDelTipo(q: Question): string {
  switch (q.type) {
    case 'true_false':
      return 'verdadero o falso'
    case 'multiple_choice':
      return 'opción múltiple'
    case 'numeric':
    case 'calculated':
      return 'respuesta numérica'
    case 'short_answer':
      return 'respuesta corta'
    default:
      return q.type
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
  /** Para scripts/qa: lo que gastó cada chequeo y con qué modelo (ya está sumado en `onUsage`). */
  onUsageChequeo?: (u: AiSdkUsage | undefined, modeloId: string, uso: UsoDelChequeo) => void
  alRespaldo?: AlRespaldo
  /** Para los tests: cuánto espera el chequeo (por defecto `TOPE_CHEQUEO_MS`). */
  topeChequeoMs?: number
  /** Para los tests: lo máximo que espera el alumno por la pista y su chequeo (por defecto `TOPE_ALUMNO_MS`). */
  topeAlumnoMs?: number
  /** Para los tests: el entorno que decide si hay chequeo fuerte (por defecto `process.env`). */
  env?: Record<string, string | undefined>
  /** Para scripts/qa/medir-pistas-am2.ts: tiempos y qué camino tomó. */
  onMedida?: (m: MedidaDePista) => void
}): Promise<string | null> {
  const q = params.question
  const edu = getEducationContext(params.nivel, params.grado, params.materia || 'la materia')
  /** La pista, con su propio tope: `null` si no llegó a tiempo. */
  const pedir = async (topeMs: number) => {
    const control = new AbortController()
    const temporizador = setTimeout(() => control.abort(), topeMs)
    try {
      const llamada = pedirSinTope(control.signal)
      // Si el modelo ignora la señal, igual no se espera de más.
      llamada.catch(() => undefined)
      const vencida = new Promise<null>((resolve) => control.signal.addEventListener('abort', () => resolve(null)))
      return await Promise.race([llamada, vencida])
    } finally {
      clearTimeout(temporizador)
    }
  }
  const pedirSinTope = (senal: AbortSignal) =>
    generateObject({
      model: modeloPara('pista', { alRespaldo: params.alRespaldo }).modelo,
      abortSignal: senal,
      schema: esquema,
      temperature: 0.4,
      maxOutputTokens: 800,
      providerOptions: OPCIONES,
      system: `${edu.rolDocente}.
Le das a un alumno UNA pista para una pregunta que todavía no respondió. La pista orienta: recuerda el concepto que hace falta, sugiere el primer paso o una pregunta guía que obligue a razonar. Máximo 2 oraciones cortas, cada una completa y terminada en punto, en castellano rioplatense con voseo, sin signos de exclamación de apertura y sin emojis ni banderas.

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

La pista es ESPECÍFICA de esta pregunta: nombra el concepto, la propiedad, el período o la parte del enunciado que hay que mirar primero, de modo que no sirva igual para cualquier otra pregunta parecida. Orienta al primer paso concreto, y ahí se frena: no descartes opciones, no hagas la cuenta, no digas el resultado.
- En verdadero/falso no inclines hacia verdadero ni hacia falso: no afirmes ni niegues la frase; indicá qué concepto conviene repasar para comprobarla. Nunca señales la palabra que decide («todos», «siempre», «nunca», «solo»), nunca preguntes si algo «se sostiene» o «tiene excepciones», no nombres un caso o contraejemplo concreto, no des la prueba ni la fecha o el dato correcto con el que comparar. Si no podés orientar sin eso, escribí una pista corta sobre el concepto y frená.
- En una pregunta de recuerdo o de definición, ubicá el tema o el período en que se estudia y, a lo sumo, con qué otro concepto se relaciona; nunca describas rasgos de la respuesta (cómo es, qué hace, dónde está, para qué sirve).
- Con una fecha o un dato en la frase (verdadero/falso), no pidas ubicarlo en un proceso ni «qué sucesos ocurrieron» ese año o en ese lugar: eso lleva derecho al veredicto. Orientá a repasar el tema en general.
- En opción múltiple de recuerdo (qué es, cuál es, qué función tiene), no menciones la función, el rasgo ni el producto de la respuesta (qué capta la luz, qué gas sale, qué necesitan las células, para qué sirve, cuál defiende una tesis). Nombrá sólo el tema grande donde se estudia y frená.
- En opción múltiple de despeje, no digas «probá multiplicar el 2 por sí mismo hasta llegar a…» ni «contá cuántas veces»: eso ES la cuenta. Nombrá la propiedad y frená.
- En opción múltiple no reformules la pregunta de modo que su respuesta sea una sola palabra u opción obvia, ni uses la pregunta guía «qué ... responde a ...»; ni enumeres los factores que son las opciones.
- En un cálculo o numérica, decí qué magnitud, fórmula o propiedad conviene usar o qué datos del enunciado identificar, sin plantear la operación final ni dar el valor.

Ejemplos (otra materia, sólo para que entiendas el criterio):
- Pregunta «¿Cuál es el resultado de 6 × 7?». Mala: «Es uno más que 41.» Buena: «Probá con la tabla del 6 o con 6 × 5 y sumale dos veces 6.»
- Pregunta «¿Quién escribió el Martín Fierro?». Mala: «Su apellido empieza con H, como el de un famoso gaucho.» Buena: «Pensá en el género gauchesco y en qué autor argentino del siglo XIX lo hizo famoso.»
- Pregunta «¿Qué gas necesitan las plantas para la fotosíntesis?». Mala: «Es el que exhalamos y su fórmula tiene un carbono.» Buena: «Recordá qué entra por las hojas y qué sale como oxígeno.»
${edu.registroLinguistico}
${EJEMPLOS_DE_RODEO}
${NOTACION_DEL_ALUMNO}`,
      prompt: `TIPO DE PREGUNTA: ${nombreDelTipo(q)}\nPREGUNTA: ${q.question}${opcionesEnTexto(q)}

LA RESPUESTA (sólo para que sepas qué NO decir): ${laRespuesta(q)}
Escribí la pista.`,
    })

  let usage: AiSdkUsage | undefined
  try {
    const topeMs = params.topeChequeoMs ?? TOPE_CHEQUEO_MS
    const deEstrategiaSinIa = () => pistaDeEstrategia(q)
    /** Por qué no sirve, o `null` si sirve (o si el chequeo no llegó: `undefined`). */
    const juzgar = async (pista: string, topeDelChequeoMs: number): Promise<string | null | undefined> => {
      // Lo que el chequeo local ya descarta no gasta la llamada de Haiku.
      if (pista.length === 0) return 'la pista salió vacía'
      if (pistaRevelaLaRespuesta(pista, q)) return 'dice la respuesta o señala una opción'
      if (nombraUnDatoDistintivoDeLaCorrecta(pista, q)) return 'nombra un dato distintivo de la respuesta'
      if (mandaAMaterialQueNoExiste(pista)) return 'manda a material de clase que no conocés'
      if (q.type === 'true_false' && senalaLaPalabraQueDecide(pista)) return 'señala la palabra que decide o sugiere una excepción: orientá al concepto a repasar, sin señalar nada de la frase'
      const c = await chequear(pista, q, { alRespaldo: params.alRespaldo, topeMs: topeDelChequeoMs })
      if (!c) return undefined
      usage = sumUsage(usage, c.usage)
      params.onUsageChequeo?.(c.usage, c.modeloId, c.uso)
      return c.regala ? c.motivo || 'regalaba la respuesta' : null
    }

    const inicio = Date.now()
    const topeAlumnoMs = params.topeAlumnoMs ?? TOPE_ALUMNO_MS
    const medida: MedidaDePista = { primeraPistaMs: 0, totalMs: 0, rehizo: false, deterministica: false, chequeoFallo: false, vencio: false, regalo: false }
    const terminar = (pista: string, deterministica = false) => {
      medida.deterministica = deterministica
      medida.totalMs = Date.now() - inicio
      params.onMedida?.(medida)
      return pista
    }

    // BO1: sin chequeo fuerte (variable ausente o apagada) NINGUNA pregunta va a la IA: pista general, sin IA.
    // BO1 paso final: aunque haya chequeo fuerte, toda pregunta cerrada (opciones, V/F) va a la general: con las opciones
    // a la vista, cualquier pista específica deja una sola viable (medición 2: 1 de 40 regalaba, en una opción múltiple).
    if (usoDelChequeo(params.env ?? process.env) !== 'verificar_pregunta' || esCerrada(q)) {
      return terminar(deEstrategiaSinIa(), true)
    }

    // BO1: la pista tiene lo que deja el tope del alumno menos lo que se reserva al chequeo.
    const primera = await pedir(Math.max(0, topeAlumnoMs - topeMs))
    medida.primeraPistaMs = Date.now() - inicio
    if (!primera) {
      medida.vencio = true
      return terminar(deEstrategiaSinIa(), true)
    }
    usage = primera.usage
    const pista = cerrarEnOracionCompleta(limpiarPista(primera.object.pista), primera.finishReason)
    const restante = topeAlumnoMs - (Date.now() - inicio)
    const veredicto = await juzgar(pista, Math.min(topeMs, Math.max(0, restante)))
    if (veredicto === undefined) {
      medida.chequeoFallo = true
      return terminar(deEstrategiaSinIa(), true)
    }
    if (veredicto === null) return terminar(pista)
    // Regala: directo la pista general, sin rehacer.
    medida.regalo = true
    return terminar(deEstrategiaSinIa(), true)
  } finally {
    params.onUsage?.(usage)
  }
}
