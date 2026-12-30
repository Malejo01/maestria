/**
 * Núcleo de generación de cuestionarios.
 *
 * Vivía dentro de app/api/generate-quiz/route.ts, lo que lo hacía imposible de
 * ejercitar sin levantar un servidor. Acá adentro no hay nada de HTTP: ni
 * Request, ni Response, ni sesión, ni rate limit. La ruta sigue siendo dueña de
 * todo eso y de la fila de `ai_usage_log`; este módulo sólo sabe pedirle
 * preguntas a Gemini y devolverlas limpias.
 *
 * Es una extracción sin cambio de comportamiento. Los tests de caracterización
 * de app/api/generate-quiz/route.test.ts se escribieron contra la ruta ANTES de
 * mover una línea y tienen que seguir pasando sin tocarse — ése es el contrato.
 * Si hay que elegir entre "más prolijo" y "idéntico", gana idéntico: los `any`
 * y las ramas tolerantes de abajo están tal como estaban.
 */
import { errorParaLog, largoParaLog } from '@/lib/log-seguro'
import { envolverLatexSuelto, escaparBarrasDeLatex, restaurarLatexCorrompido } from '@/lib/escapar-latex-json'
import { opcionesEquivalentes } from '@/lib/opciones-equivalentes'
import { limpiarGrafico, temasDeFunciones } from '@/lib/grafico'
import { instanciarCalculada } from '@/lib/calculada'
import { problemaDeTipoMoodle } from '@/lib/tipos-moodle'
import { MOTIVO_DE_CALIDAD, problemaDeCalidad, type ProblemaDeCalidad } from '@/lib/validar-tipos-moodle'
import { generateObject, generateText, type LanguageModel, type RepairTextFunction } from 'ai'
import { esFalloDelProveedor } from '@/lib/fallo-del-proveedor'
import { esIaNoDisponibleTipado } from '@/lib/ia-no-disponible-error'
import { anclarTema } from '@/lib/a-reforzar'
import { seccionEvitar, type PreguntaAEvitar } from '@/lib/valoraciones'
import { z } from 'zod'
import { buildEducationSystemPrompt, maxPreguntasConOrientacion, repartirCuotaDeOrientacion, type ContextoProfesionalCarrera } from '@/lib/education-context'
import type { PerfilAlumnos } from '@/lib/perfil-alumnos'
import { captureAiSchemaFailure, captureRouteFailure } from '@/lib/observability'
import { usoDelError, type AiSdkUsage } from '@/lib/ai-usage'
import { repartirConteos, repartirMezclaEnPartes } from '@/lib/mezcla-repartida'
import { TOPE_POR_LLAMADA, repartirEnLlamadas } from '@/lib/reparto-en-llamadas'
import { contenidoParaComparar, normalizeQuestionText, numericSignature, plantillaDePregunta, plantillasParecidas, type PlantillaDePregunta } from '@/lib/question-dedup'
import { normalizarFraccionGenerada } from '@/lib/fraccion'
import { pideMasDeUnValor } from '@/lib/consigna-multiple'
import { problemaDeFormato, MOTIVO_DE_FORMATO } from '@/lib/consigna-sin-formato'
import { corregirTipoDePregunta, MOTIVO_DE_PROBLEMA } from '@/lib/validar-tipo-de-pregunta'
import {
  buildQuestionMixInstruction,
  mergeQuestionTypeMixes,
  parseQuestionTypeMix,
  questionTypesFromMix,
  restrictQuestionTypeMix,
  type QuestionTypeMix,
} from '@/lib/question-mix'
import { sql } from '@/lib/db'
import { modeloPara, verificadorApagado, type AlRespaldo, type EsfuerzoIA } from '@/lib/modelos-ia'
import { esVerificable, verificarPregunta, type Llamar } from '@/lib/verificar-pregunta'
import { idDePregunta } from '@/lib/stream-generacion'
import { repartirEnLotes, repartirTemas } from '@/lib/generacion-en-vivo'
import { AVISOS_EN_VIVO, TOPES } from '@/lib/textos'
import { isConceptualNumericQuestion, questionTypesForMode, scopeUnitsToTopics } from '@/lib/quiz-scope'
import { limitarMezcla, maximoPorTipo, tiposPermitidos, type AreaId, type Modo } from '@/lib/areas'
import {
  BLOQUE_LATEX,
  bloqueDeNotacion,
  caracterDeLaPregunta,
  descripcionDelModo,
  excedeElTope,
  mezclaDelArea,
  rolDeLaGeneracion,
  seccionDeArea,
} from '@/lib/area-para-generar'
import { areaParaGenerar } from '@/lib/area-para-generar-server'
import { MOTIVO_DE_AREA, problemaDeArea } from '@/lib/validar-area'
import { LARGOS_DEL_PEDIDO, textoDentroDelLargo } from '@/lib/datos-del-pedido'
import {
  completarTipos,
  planDeTipos,
  repartirEntreMitades,
  sinTiposDeCalculo,
  tiposFaltantes,
  TIPOS_CON_CALCULO,
  unirAvisos,
  type AvisoDeTipo,
} from '@/lib/tipos-garantizados'


/**
 * Ronda X · X3 — El gráfico de funciones. Va en el system prompt sólo si los
 * temas son de funciones; la app lo dibuja (lib/grafico.ts) y lo lleva a la
 * impresión y al Moodle XML.
 */
export const BLOQUE_GRAFICO = `GRÁFICOS DE FUNCIONES:
- Los temas de esta tanda son de funciones: en más o menos una de cada cuatro preguntas (AL MENOS UNA por tanda), la consigna se responde mirando la curva y la pregunta trae el campo "grafico". Buenas consignas: leer raíces, ordenada al origen, vértice, intervalos de crecimiento o de positividad, asíntotas, comparar dos funciones, reconocer qué fórmula corresponde al gráfico.
- En las demás preguntas no pongas "grafico".
- Formato: "grafico": { "expresiones": ["x^2 - 4"], "dominio": [-4, 4], "puntos": [{ "x": 2, "y": 0, "etiqueta": "A" }] }
- "expresiones": de 1 a 3, en función de x, como en la calculadora: x^2, 2x + 1, sqrt(x), abs(x), exp(x), ln(x), log(x) (también natural), log10(x), sin(x), cos(x), tan(x). Ninguna otra función. Sin "y =" ni "f(x) =".
- "dominio": [mínimo, máximo] de x, que muestre lo importante (las raíces, el vértice, el corte con los ejes).
- "puntos" (opcional): los que la pregunta nombra. La "etiqueta" es solo una letra (A, B, P), nunca coordenadas ni palabras que nombren la respuesta ("raíz", "vértice", "discontinuidad").
- Si la pregunta pide leer algo del gráfico, el enunciado lo dice ("Observá el gráfico…") y la respuesta se puede leer con las marcas de los ejes.`

// Schema Zod — un tipo por variante, discriminado por "type". Agregar un tipo
// nuevo (essay, matching...) es sumar una variante acá + un caso en el switch
// de PROMPT_FIELD_BLOCKS + un caso en el switch de shuffle más abajo.
const baseQuestionFields = {
  id: z.string().optional(),
  topic: z.string().optional(),
  topicName: z.string().optional(),
  question: z.string(),
  explanation: z.string(),
  // Ronda X · X3: el gráfico, sólo en temas de funciones (BLOQUE_GRAFICO).
  grafico: z
    .object({
      expresiones: z.array(z.string()),
      dominio: z.array(z.number()),
      puntos: z.array(z.object({ x: z.number(), y: z.number(), etiqueta: z.string().optional() })).optional(),
    })
    .optional(),
}

const multipleChoiceQuestionSchema = z.object({
  ...baseQuestionFields,
  type: z.literal('multiple_choice'),
  options: z.array(z.string()),
  correctAnswer: z.number(),
})

const shortAnswerQuestionSchema = z.object({
  ...baseQuestionFields,
  type: z.literal('short_answer'),
  acceptedAnswers: z.array(z.string()).min(1),
})

const trueFalseQuestionSchema = z.object({
  ...baseQuestionFields,
  // M2: lo ve el modelo en el esquema. No se valida acá (un refine tiraría la
  // tanda entera): lo que se escape lo arregla `corregirTipoDePregunta`.
  question: z.string().describe('Una AFIRMACIÓN que se pueda juzgar verdadera o falsa. Sin "¿" y sin "?" al final.'),
  type: z.literal('true_false'),
  correctAnswer: z.boolean(),
})

const numericQuestionSchema = z.object({
  ...baseQuestionFields,
  type: z.literal('numeric'),
  correctAnswer: z.number(),
  tolerance: z.number().optional(),
  // K2: la respuesta como fracción. Opcional, y se normaliza después
  // (`normalizarFraccionGenerada`): la fracción manda sobre `correctAnswer`.
  fraccion: z.object({ numerador: z.number().int(), denominador: z.number().int() }).optional(),
  exigeIrreducible: z.boolean().optional(),
  admiteMixto: z.boolean().optional(),
  // L3: la consigna pide factorizar; `correctAnswer` es el número. Si la IA no
  // lo marca y la consigna lo pide, lo marca `normalizarFraccionGenerada`.
  forma: z.enum(['factorizacion']).optional(),
})

// Ronda T · F2: varias correctas (Moodle multichoice con single = false).
const multipleResponseQuestionSchema = z.object({
  ...baseQuestionFields,
  type: z.literal('multiple_response'),
  options: z.array(z.string()),
  correctAnswers: z.array(z.number()),
})

// Ronda T · F3: emparejamiento (Moodle matching).
const matchingQuestionSchema = z.object({
  ...baseQuestionFields,
  type: z.literal('matching'),
  pairs: z.array(z.object({ left: z.string(), right: z.string() })),
  distractors: z.array(z.string()).optional(),
})

// Ronda T · F4: ordenamiento (Moodle ordering). `items` en el orden correcto.
const orderingQuestionSchema = z.object({
  ...baseQuestionFields,
  type: z.literal('ordering'),
  items: z.array(z.string()),
})

// Ronda T · F5: completar los huecos (Moodle gapselect y ddwtos).
const gapsFields = { text: z.string(), choices: z.array(z.string()) }
const gapselectQuestionSchema = z.object({ ...baseQuestionFields, type: z.literal('gapselect'), ...gapsFields })
const ddwtosQuestionSchema = z.object({ ...baseQuestionFields, type: z.literal('ddwtos'), ...gapsFields })

// Ronda T · F6: la palabra faltante (GIFT missing word).
const missingWordQuestionSchema = z.object({
  ...baseQuestionFields,
  type: z.literal('missing_word'),
  text: z.string(),
  options: z.array(z.string()),
  correctAnswer: z.number(),
})

// Ronda T · F7: calculada (Moodle calculated). `question` llega con los
// comodines {a}, {b}; al final se sortean los valores (instanciarCalculada).
const calculatedQuestionSchema = z.object({
  ...baseQuestionFields,
  type: z.literal('calculated'),
  formula: z.string(),
  variables: z.array(z.object({ name: z.string(), min: z.number(), max: z.number(), decimals: z.number() })),
  tolerance: z.number().optional(),
  plantilla: z.string().optional(),
  valores: z.record(z.string(), z.number()).optional(),
  correctAnswer: z.number().optional(),
})

// Ronda W · W5: respuesta larga (ensayo), con su rúbrica de 3 a 5 criterios.
const essayQuestionSchema = z.object({
  ...baseQuestionFields,
  type: z.literal('essay'),
  rubrica: z.array(z.object({ criterio: z.string() })),
})

const questionSchema = z.discriminatedUnion('type', [
  multipleChoiceQuestionSchema,
  shortAnswerQuestionSchema,
  trueFalseQuestionSchema,
  numericQuestionSchema,
  multipleResponseQuestionSchema,
  matchingQuestionSchema,
  orderingQuestionSchema,
  gapselectQuestionSchema,
  ddwtosQuestionSchema,
  missingWordQuestionSchema,
  calculatedQuestionSchema,
  essayQuestionSchema,
])

export const quizSchema = z.object({
  questions: z.array(questionSchema),
}).transform(data => ({
  questions: data.questions.map((q, idx) => ({
    ...q,
    id: q.id || `q${idx + 1}`,
    topic: q.topic || 'unknown',
    topicName: q.topicName || 'Unknown Topic',
  }))
}))

/**
 * Una pregunta ya validada por `quizSchema`.
 *
 * Sale del propio esquema Zod en vez de escribirse a mano: es la única forma de
 * que no se desincronice cuando se agregue un tipo de pregunta nuevo. Describe
 * lo que la generación DEVUELVE; adentro del módulo las preguntas siguen
 * viajando sin tipo mientras se reparan y se barajan, que es donde todavía no
 * hay garantías que ofrecer.
 */
export type GeneratedQuestion = z.infer<typeof quizSchema>['questions'][number]

export const QUESTION_TYPE_VALUES = ['multiple_choice', 'short_answer', 'true_false', 'numeric', 'multiple_response', 'matching', 'ordering', 'gapselect', 'ddwtos', 'missing_word', 'calculated', 'essay'] as const
export type QuestionType = (typeof QUESTION_TYPE_VALUES)[number]

/** F5: lo mismo para seleccionar y para arrastrar. */
const CAMPOS_DE_HUECOS = `- question: la consigna corta ("Completá el texto con las palabras que faltan.").
- text: un párrafo de 2 a 4 oraciones con 3 a 5 huecos escritos [[1]], [[2]], [[3]]… en orden, cada uno UNA sola vez, en lugar de una palabra o expresión corta que se deduce del tema. NUNCA menos de 3 huecos ni más de 5, y ningún número salteado.
- choices: array de strings que EMPIEZA con la palabra correcta de cada hueco, en orden ([[1]] → choices[0], [[2]] → choices[1]…), y SIGUE con 2 o 3 distractores del mismo tipo (que no encajen en ningún hueco). Todas distintas, cortas, sin LaTeX. En total, la cantidad de huecos más 2 o 3.
- Cada hueco tiene UNA sola palabra posible entre las opciones.`

const PROMPT_FIELD_BLOCKS: Record<QuestionType, string> = {
  multiple_choice: `TIPO "multiple_choice":
- type: "multiple_choice"
- options: array de 4 strings
- correctAnswer: number (índice 0-based de la opción correcta)`,
  short_answer: `TIPO "short_answer":
- type: "short_answer"
- acceptedAnswers: array de 1 a 6 strings: TODAS las formas en que se escribe la respuesta correcta (sinónimos, con artículo y sin artículo, abreviaturas, el número en cifras y en palabras). Cortas, sin explicación.
- La consigna admite UNA sola respuesta correcta. NUNCA "nombrá un ejemplo", "mencioná una…", "alguno de…", "¿qué es…?" con definición abierta, ni consignas que pidan explicar, describir o justificar: eso va como otro de los tipos pedidos.
- UNA CONSIGNA, UNA RESPUESTA: la pregunta pide exactamente un resultado. Si el tema tiene dos cálculos (por ejemplo media y mediana), hacé dos preguntas separadas. Tampoco el mismo resultado de dos maneras ("como fracción y su decimal"), ni "y también…" o "ambos".`,
  true_false: `TIPO "true_false":
- type: "true_false"
- correctAnswer: boolean (true o false)
- question: una AFIRMACIÓN que se pueda juzgar, sin "¿" y sin "?" al final. Nunca una pregunta ("¿qué sucede…?", "¿cómo…?", "¿por qué…?"): no se contesta con Verdadero o Falso.
- UNA sola afirmación: nunca dos unidas con "y", "pero" o ";" (una podría ser verdadera y la otra falsa).
- Sin doble negación ("no es falso que…", "no deja de ser…"): escribila en positivo, y que no dependa de cómo se la lea.
- La explicación llega a la misma conclusión que correctAnswer: nunca dice que es falsa una marcada como true, ni al revés.`,
  numeric: `TIPO "numeric":
- type: "numeric"
- correctAnswer: number
- tolerance: number opcional (margen de error aceptado, omitir si la respuesta debe ser exacta)
- fraccion: { "numerador": entero, "denominador": entero } OPCIONAL. Ponelo SIEMPRE que la respuesta sea una fracción que no da un decimal exacto (2/3 + 1/4 → { "numerador": 11, "denominador": 12 }, nunca 0.9166666666666666), cuando el tema sea de fracciones, o cuando la consigna pida "fracción", "expresión irreducible" o "simplificá" (Simplificá 42/56 → { "numerador": 3, "denominador": 4 }, nunca 0.75). Con fraccion, correctAnswer es su valor decimal.
- exigeIrreducible: boolean OPCIONAL. true si la consigna pide la expresión irreducible o simplificar: entonces 6/8 no vale por 3/4.
- admiteMixto: boolean OPCIONAL. true sólo si el enunciado admite responder con un número mixto (1 1/2).
- forma: "factorizacion" OPCIONAL. OBLIGATORIO cuando la consigna pide factorizar, descomponer en factores primos o escribir como producto de potencias o de primos ("Descomponé 60 en factores primos" → correctAnswer: 60, forma: "factorizacion"). correctAnswer es el NÚMERO; el alumno responde el producto (2^2·3·5) y se corrige que todos los factores sean primos y den ese número.
- Usalo SOLO cuando la respuesta es un único número que sale de un cálculo o un conteo (ej: "Calculá el MCD(24, 36)" → 12).
- UNA CONSIGNA, UNA RESPUESTA: hay un solo casillero, así que la pregunta pide exactamente un resultado. NUNCA "calculá la media y la mediana", "el perímetro y el área", "el MCD y el MCM", dos preguntas en una ("¿cuánto…? ¿y cuántos…?"), "a) … b) …", el mismo resultado de dos maneras ("como fracción irreducible y su valor decimal"), "y también…" ni "ambos". Si el tema tiene dos cálculos, hacé dos preguntas separadas.
- NUNCA lo uses para preguntas que se responden con palabras (explicar, justificar, identificar un error, nombrar un concepto o una propiedad), ni para codificar sí/no o verdadero/falso como 1/0. Si la respuesta es conceptual, usá otro de los tipos pedidos.`,
  multiple_response: `TIPO "multiple_response" (opción múltiple con VARIAS correctas):
- type: "multiple_response"
- options: array de 5 strings
- correctAnswers: array con los índices 0-based de TODAS las correctas: entre 2 y 3 (nunca 1, nunca todas)
- question: tiene que decir que hay más de una correcta ("Marcá todas las que correspondan", "¿Cuáles de estas…?").
- Cada opción se juzga sola: correcta o incorrecta, sin "todas las anteriores" ni "ninguna de las anteriores".`,
  matching: `TIPO "matching" (emparejamiento):
- type: "matching"
- pairs: array de 4 a 5 objetos { "left": string, "right": string }. Cada "left" va con UN solo "right", y ningún "right" sirve para dos "left".
- distractors: array OPCIONAL de 1 o 2 strings: respuestas de más que NO van con ningún "left" (del mismo tipo que los "right", para que no se descarten solas).
- question: la consigna ("Uní cada concepto con su definición", "Relacioná cada autor con su teoría").
- Los "right" son CORTOS (hasta 8 palabras), en texto plano, SIN LaTeX ni símbolos $: en Moodle se eligen de una lista.`,
  ordering: `TIPO "ordering" (ordenamiento):
- type: "ordering"
- items: array de 4 a 6 strings EN EL ORDEN CORRECTO (el sistema los baraja después).
- question: dice el criterio del orden ("Ordená de la más antigua a la más reciente", "Ordená los pasos del método").
- Tiene que haber UN SOLO orden correcto y sin ambigüedades: etapas, pasos de un procedimiento, fechas, de menor a mayor. Nada de "por importancia".
- Cada elemento es corto (hasta 12 palabras) y distinto de los otros.`,
  gapselect: `TIPO "gapselect" (seleccionar la palabra de cada hueco):
- type: "gapselect"
${CAMPOS_DE_HUECOS}`,
  ddwtos: `TIPO "ddwtos" (arrastrar palabras al texto):
- type: "ddwtos" (escrito así: es un tipo distinto de "gapselect", con los mismos campos)
${CAMPOS_DE_HUECOS}`,
  missing_word: `TIPO "missing_word" (la palabra que falta):
- type: "missing_word"
- question: la consigna corta ("Elegí la palabra que falta.").
- text: UNA oración con UN solo hueco escrito [[1]] en lugar de la palabra o expresión clave.
- options: array de 4 strings cortos, sin LaTeX: la correcta y 3 que encajen en la gramática pero no en el sentido.
- correctAnswer: number (índice 0-based de la correcta en options).`,
  calculated: `TIPO "calculated" (calculada, con comodines):
- type: "calculated"
- question: el enunciado con 1 a 3 comodines entre llaves en lugar de los datos ("Un bien cuesta {p} pesos y sube un {x} %. ¿Cuánto cuesta ahora?"). Cada comodín aparece en el enunciado.
- formula: la cuenta con esos comodines, en la sintaxis de Moodle: números con punto, + - * /, paréntesis y las funciones pow(a, b), sqrt(), abs(), round(x, d), min(), max(), pi(). NUNCA "^" (para potencias, pow). Ej: "{p} * (1 + {x} / 100)".
- variables: array con un objeto por comodín { "name": "p", "min": 100, "max": 500, "decimals": 0 }: rangos razonables para el tema, que nunca den división por cero ni raíz de negativo.
- tolerance: number, SIEMPRE: la tolerancia relativa (0.01 = 1 %).
- Al menos un comodín: NUNCA escribas los datos que cambian como números fijos. Cada comodín del enunciado está en la fórmula y en variables, y al revés.
- El enunciado, sin LaTeX ni signos $ (los comodines entre llaves ya son la notación de Moodle).
- NO pongas valores ni la respuesta: los números los sortea el sistema y la respuesta sale de la fórmula. Nunca "si a = 2 y b = 5" en el enunciado.
- Ejemplo completo: { "type": "calculated", "question": "Una empresa compra mercaderías por {m} pesos y paga el {x} % al contado. ¿Cuánto queda a pagar?", "formula": "{m} * (1 - {x} / 100)", "variables": [{ "name": "m", "min": 50000, "max": 300000, "decimals": 0 }, { "name": "x", "min": 10, "max": 60, "decimals": 0 }], "tolerance": 0.01 }`,
  essay: `TIPO "essay" (respuesta larga, la corrige el docente con una rúbrica):
- type: "essay"
- question: una consigna abierta que pide desarrollar con palabras propias (explicar, analizar un caso, comparar, argumentar), respondible en 1 o 2 párrafos. Nunca una cuenta ni algo que se conteste con una palabra.
- rubrica: array de 3 a 5 objetos { "criterio": string }: lo que tiene que tener una buena respuesta, cada uno observable y distinto ("Define el concepto con sus palabras", "Da un ejemplo propio", "Relaciona el caso con el concepto").
- explanation: los puntos clave que tendría una respuesta completa (lo lee el docente al corregir).`,
}

function buildTypeInstructions(
  questionTypes: QuestionType[],
  questionMix: QuestionTypeMix | undefined,
  questionCount: number,
  /** Ronda T · A4: sin nada cuantitativo, el porqué no habla de modelar y resolver. */
  conceptual = false,
): string {
  const blocks = questionTypes.map((type) => PROMPT_FIELD_BLOCKS[type]).join('\n\n')
  const typesList = questionTypes.join(', ')

  // Con mezcla declarada, el reparto es numérico y explícito; sin ella queda el
  // "de forma pareja" de siempre, que es lo que ve todo K-12.
  const mixInstruction = buildQuestionMixInstruction(questionMix, questionCount, conceptual ? RAZON_CONCEPTUAL : undefined)
  const distribution = mixInstruction || 'Distribuí las preguntas de forma pareja entre los tipos solicitados.'

  return `CAMPOS COMUNES A TODA PREGUNTA (además de los específicos del tipo):
- id: string (ej: "q1", "q2")
- topic: string (ID del tema)
- topicName: string (nombre del tema)
- question: string (enunciado adaptado a la edad, con LaTeX entre $ si aplica)
- explanation: string (2-4 frases con tono empático y lenguaje acorde a la edad del estudiante)

TIPOS DE PREGUNTA A GENERAR (usa el campo "type" con EXACTAMENTE uno de estos valores: ${typesList}):

${blocks}
${questionTypes.length > 1
  ? `
${distribution}

MUY IMPORTANTE — NO REPITAS EL MISMO EJERCICIO EN DOS FORMATOS:
Dos preguntas son la MISMA aunque cambien de tipo o de redacción si se resuelven
con la misma cuenta o evalúan el mismo caso puntual. Por ejemplo, "¿Cuál es el
resultado de $7^2$?" (opción múltiple) y "Si calculamos el cuadrado de 7, ¿qué
número obtenemos?" (respuesta corta) son la misma pregunta disfrazada: está mal.
Cada pregunta tiene que usar números o casos DISTINTOS de las demás, no solo
otro formato.`
  : ''}`
}

const RAZON_CONCEPTUAL = `La mezcla equilibra reconocer y producir: con más de un tipo, ninguno puede ser más de la mitad.
Un cuestionario de puro verdadero o falso se aprueba adivinando la mitad; las de respuesta corta
y las de opción múltiple con casos obligan a usar el concepto. Si un tema te resulta difícil de
plantear como respuesta corta, planteá un caso breve y pedí el concepto que lo explica.`

function shuffleInPlace<T>(arr: T[], azar: () => number = Math.random): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

/** Shuffles options + remaps correctAnswer for multiple_choice (and
 *  correctAnswers for multiple_response, F2) — every other type has no
 *  options array to shuffle, so it passes through as-is. */
export function shuffleAndRenumber(question: GeneratedQuestion, newId: string, azar: () => number = Math.random): GeneratedQuestion {
  // F7: la calculada sortea sus valores acá (ya pasó por la validación) y
  // queda con la plantilla, los valores y la correcta.
  if (question.type === 'calculated') {
    const instanciada = instanciarCalculada({ ...question, tolerance: question.tolerance ?? 0.01 })
    return { ...(instanciada ?? question), id: newId }
  }
  if (question.type === 'multiple_response') {
    const conIndice = question.options.map((text: string, index: number) => ({ text, index }))
    shuffleInPlace(conIndice, azar)
    const correctas = new Set<number>(question.correctAnswers)
    return {
      ...question,
      id: newId,
      options: conIndice.map((o: { text: string }) => o.text),
      correctAnswers: conIndice.flatMap((o: { index: number }, i: number) => (correctas.has(o.index) ? [i] : [])),
    }
  }
  if (question.type !== 'multiple_choice' && question.type !== 'missing_word') {
    return { ...question, id: newId }
  }

  const optionsWithIndex = question.options.map((text: string, index: number) => ({ text, index }))
  shuffleInPlace(optionsWithIndex, azar)

  const newOptions = optionsWithIndex.map((o: { text: string }) => o.text)
  const newCorrectAnswer = optionsWithIndex.findIndex((o: { index: number }) => o.index === question.correctAnswer)

  return {
    ...question,
    id: newId,
    options: newOptions,
    correctAnswer: newCorrectAnswer,
  }
}

/**
 * LS255 · El modelo gastó todo `maxOutputTokens` y no devolvió texto (`finishReason: 'length'` con la respuesta vacía),
 * típicamente porque el pensamiento adaptivo consumió el tope. Es un error propio y reconocible: reintentar el mismo
 * pedido con el mismo tope da lo mismo (`esErrorDeParseo` lo deja afuera). Lleva solo números, nunca contenido.
 */
export class ErrorTopeDeSalida extends Error {
  readonly tokensDeSalida?: number
  readonly tokensDeRazonamiento?: number
  constructor(datos: { tokensDeSalida?: number; tokensDeRazonamiento?: number } = {}) {
    super('La respuesta del modelo se cortó por el tope de salida y llegó vacía.')
    this.name = 'ErrorTopeDeSalida'
    this.tokensDeSalida = datos.tokensDeSalida
    this.tokensDeRazonamiento = datos.tokensDeRazonamiento
  }
}

/** LS255 · De una respuesta o un error del SDK, solo los números que explican un corte (sin texto ni prompt). */
export function datosDeCorte(fuente: unknown): { finishReason?: string; tokensDeSalida?: number; tokensDeRazonamiento?: number } {
  const f = (fuente ?? {}) as { finishReason?: unknown; usage?: { outputTokens?: unknown; reasoningTokens?: unknown; outputTokenDetails?: { reasoningTokens?: unknown } } }
  const num = (v: unknown) => (typeof v === 'number' ? v : undefined)
  return {
    finishReason: typeof f.finishReason === 'string' ? f.finishReason : undefined,
    tokensDeSalida: num(f.usage?.outputTokens),
    tokensDeRazonamiento: num(f.usage?.outputTokenDetails?.reasoningTokens) ?? num(f.usage?.reasoningTokens),
  }
}

/** LS409b · ¿la llamada se cortó por el tope de salida? (el error propio, o el del SDK con `finishReason: 'length'`: texto parcial que no se pudo reparar). */
export function cortePorLargo(error: unknown): boolean {
  return error instanceof ErrorTopeDeSalida || datosDeCorte(error).finishReason === 'length'
}

/**
 * AU6b: ¿el error es de lectura de lo que devolvió la IA (JSON/esquema)? Sólo ésos
 * se reintentan solos; un 429, un 402, un corte o una caída de red, no.
 */
export function esErrorDeParseo(error: unknown): boolean {
  // LS255 · El mismo pedido con el mismo tope de salida vuelve a quedar vacío: no se reintenta.
  if (error instanceof ErrorTopeDeSalida) return false
  const mensaje = error instanceof Error ? `${error.name} ${error.message}` : String(error)
  if (/abort|timeout|timed out|(?<!\d)429(?!\d)|(?<!\d)402(?!\d)|rate.?limit|quota|fetch failed|econn|enotfound|network/i.test(mensaje)) return false
  return /no object generated|json|could not parse|type validation|schema/i.test(mensaje)
}

export const repairQuizJson: RepairTextFunction = async ({ text }) => {
  const cleaned = text.replace(/```(?:json)?/gi, '').replace(/```/g, '').trim()

  // First, try to find and extract the JSON object
  const match = cleaned.match(/\{[\s\S]*\}/)
  if (!match) {
    console.warn('[repairQuizJson] No JSON structure found')
    return null
  }

  let candidate = match[0]

  // Remove trailing commas before } or ]
  candidate = candidate.replace(/,\s*([}\]])/g, '$1')

  // Fix common escaping issues
  // LS1: barras de LaTeX dentro de strings (una sola barra, o ya duplicada).
  candidate = escaparBarrasDeLatex(candidate)

  // Fix unescaped quotes inside strings (common issue)
  // This is tricky - try to fix common patterns
  candidate = candidate.replace(/: "([^"]*)"([^,}\]])/g, (match, content, next) => {
    // If content has unescaped quotes, escape them
    const fixed = content.replace(/([^\\])"/g, '$1\\"')
    return `: "${fixed}"${next}`
  })

  return candidate
}

/**
 * Escapes `\uXXXX` que llegaron como TEXTO al alumno (ids 1430-1448 del 10/08:
 * un intento entero leyó "parábola").
 *
 * Reproducido el 25/08/2026: el modelo emite `par\\u00e1bola` — doble
 * backslash, el mismo hábito con el que escribe `\\frac` para que el JSON
 * signifique `\frac`, aplicado donde no corresponde. Eso es JSON VÁLIDO cuyo
 * valor es el texto literal `parábola`, así que ni `repairQuizJson` ni el
 * parser tienen nada que arreglar: la regex de reparación (que la nota del
 * backlog señalaba como sospechosa) nunca toca `\u` — está en su lookahead de
 * exclusión — y el parse sale bien. El defecto sólo se ve acá, después de
 * parsear.
 *
 * Acotado a la mitad ALTA de Latin-1 (``-`ÿ`), el mismo recorte que
 * la regla del lint (lib/qa/lint-questions.ts) y por la misma razón: ahí viven
 * las tildes y los `¿¡` del castellano, y un `A` literal puede ser el tema
 * legítimo de una pregunta de sistemas sobre codificación.
 */
function decodeStrandedUnicodeEscapes(text: string): string {
  return text.replace(/\\u00([89a-fA-F][0-9a-fA-F])/g, (_match, hex: string) =>
    String.fromCharCode(parseInt(hex, 16))
  )
}

function normalizeLogicalNotation(text: string): string {
  return envolverLatexSuelto(decodeStrandedUnicodeEscapes(restaurarLatexCorrompido(text))
    .replace(/\\leftrightarrow/g, '↔')
    .replace(/\\rightarrow/g, '→')
    .replace(/\\wedge/g, '∧')
    .replace(/\\vee/g, '∨')
    .replace(/\\neg\s*/g, '¬')
    // Recover already-corrupted tokens like "egp" or "eg(q∨r)".
    .replace(/(^|[\s(])eg(?=[a-zA-Z(])/gi, '$1¬'))
}

function normalizeQuestionSetLogicalNotation(questions: GeneratedQuestion[]): GeneratedQuestion[] {
  // K2: la fracción de una `numeric` (simplificada, y recuperada del decimal si
  // la consigna pide una fracción y la IA mandó sólo el número).
  return questions.map((original) => (original?.type === 'numeric' ? normalizarFraccionGenerada(original) : original)).map((question: GeneratedQuestion & { options?: unknown; acceptedAnswers?: unknown }) => ({
    ...question,
    // X3: un gráfico que no se puede dibujar se saca (la pregunta queda).
    ...(question.grafico ? { grafico: limpiarGrafico(question.grafico) ?? undefined } : {}),
    question: normalizeLogicalNotation(String(question.question || '')),
    explanation: normalizeLogicalNotation(String(question.explanation || '')),
    ...(Array.isArray(question.options)
      ? { options: question.options.map((option: unknown) => normalizeLogicalNotation(String(option))) }
      : {}),
    // Sólo la decodificación, no la notación lógica: acá el texto es lo que se
    // compara contra lo que tipea el alumno, y `á` varado ahí hace
    // incorregible la pregunta igual que en el enunciado.
    ...(Array.isArray(question.acceptedAnswers)
      ? {
          acceptedAnswers: question.acceptedAnswers.map((answer: unknown) =>
            decodeStrandedUnicodeEscapes(String(answer))
          ),
        }
      : {}),
  }))
}

export function cleanGeminiResponse(text: string): string {
  // Remove markdown code blocks
  let cleaned = text.replace(/```(?:json)?/gi, '').replace(/```/g, '').trim()

  // Remove "json" prefix if it appears at the start
  cleaned = cleaned.replace(/^json\s*/i, '')

  // Remove common prefixes/suffixes Gemini adds
  cleaned = cleaned.replace(/^Here.*?:?\s*/i, '')
  cleaned = cleaned.replace(/^Response.*?:?\s*/i, '')

  // Remove trailing text after the last }
  const lastBrace = cleaned.lastIndexOf('}')
  if (lastBrace !== -1) {
    cleaned = cleaned.substring(0, lastBrace + 1)
  }

  return cleaned.trim()
}

export function extractFirstJsonObject(text: string): string | null {
  // Try direct brace match first
  const cleaned = text.replace(/```(?:json)?/gi, '').replace(/```/g, '').trim()

  // Find the first { and last }
  const firstBrace = cleaned.indexOf('{')
  if (firstBrace === -1) {
    console.warn('[extractFirstJsonObject] No opening brace found')
    return null
  }

  let braceCount = 0
  let lastValidBrace = -1

  for (let i = firstBrace; i < cleaned.length; i++) {
    if (cleaned[i] === '{') braceCount++
    else if (cleaned[i] === '}') {
      braceCount--
      if (braceCount === 0) {
        lastValidBrace = i
        break
      }
    }
  }

  if (lastValidBrace === -1) {
    console.warn('[extractFirstJsonObject] Mismatched braces, braceCount ended at:', braceCount)
    return null
  }

  const extracted = cleaned.substring(firstBrace, lastValidBrace + 1)
  return extracted
}

async function generateQuizBatchWithFallback({
  subject,
  curriculum,
  modeDescription,
  topicsText,
  questionCount,
  cuotaOrientacion,
  previousNote,
  pedagogyNote,
  specialistRole,
  difficulty,
  nivel,
  grado,
  contextoProfesional,
  perfilAlumnos,
  contenido,
  questionTypes,
  questionMix,
  area,
  seccionArea,
  notacion,
  sinCalculo,
  onUsage,
  modelo,
  alRespaldo,
  abortSignal,
  partido,
}: {
  subject: string
  curriculum: string
  modeDescription: string
  topicsText: string
  questionCount: number
  /** BD14b: cuántas de estas preguntas pueden usar la orientación (la cuota de este lote; el tope es del cuestionario entero). */
  cuotaOrientacion?: number
  previousNote: string
  pedagogyNote: string
  specialistRole: string
  difficulty: string
  nivel?: string
  grado?: string
  contextoProfesional?: ContextoProfesionalCarrera
  perfilAlumnos?: PerfilAlumnos | null
  /** O3: unidades y temas de la tanda (para reconocer una unidad de didáctica). */
  contenido?: { unidades: string[]; temas: string[] }
  questionTypes: QuestionType[]
  /** Reparto por tipo que declara el programa de cátedra (migración 023). */
  questionMix?: QuestionTypeMix
  /** Ronda T · A4: el área de la materia (lib/areas.ts). */
  area?: AreaId
  /** Ronda T · A4: "ÁREA Y CÓMO SE EVALÚA" (rol, modo, ejemplos). */
  seccionArea?: string
  /** Ronda T · A4: los bloques de notación que corresponden (LaTeX sólo si algo es cuantitativo). */
  notacion?: string
  /** Ronda T · A4: todas las unidades son conceptuales (el porqué de la mezcla cambia). */
  sinCalculo?: boolean
  /**
   * Se invoca por CADA llamada al modelo, incluidas las del camino de fallback.
   * Una sola request puede gastar tres veces lo que sugiere su única fila de
   * rate limit, y el dashboard tiene que reflejarlo.
   */
  onUsage?: (usage: AiSdkUsage | undefined) => void
  /** Ronda Y · Y4: SÓLO para medir otro modelo (scripts/qa/comparar-gemini-claude.ts). Sin esto, el de siempre. */
  modelo?: LanguageModel
  /** AH3: se llama si el principal falló y se pasó al respaldo (para anotar el modelo real en ai_usage_log). */
  alRespaldo?: AlRespaldo
  /** AM1: corta la llamada si el cliente se fue. */
  abortSignal?: AbortSignal
  /** LS409b: esta llamada es una PARTE de un pedido grande. Si el objeto corta por `length`, no se gasta otro intento de texto del mismo tamaño: se lanza `ErrorTopeDeSalida` y quien reparte la parte en dos. */
  partido?: boolean
}) {
  const educationPrompt = buildEducationSystemPrompt({
    nivel,
    grado,
    materia: subject,
    difficulty,
    contextoProfesional,
    perfilAlumnos,
    contenido,
    area,
    cantidad: questionCount,
    cuotaOrientacion,
  })

  const systemPrompt = `${educationPrompt}
${specialistRole ? `\nASPECTO ADICIONAL DE MATERIA: ${specialistRole}` : ''}
${seccionArea ? `\n${seccionArea}\n` : ''}

Tu única tarea es generar un objeto JSON que contenga un array de preguntas.
ADAPTA el estilo de las preguntas estrictamente a la materia solicitada (${subject}) y al nivel/grado del estudiante.

INSTRUCCIONES CRÍTICAS:
1. Genera EXACTAMENTE ${questionCount} preguntas.
2. Responde SOLO con JSON válido. Sin markdown, sin explicaciones fuera del JSON, sin comentarios.
3. Estructura: { "questions": [ { ...campos según tipo... }, ... ] }
4. Ortografía: todo el texto (enunciados, opciones, respuestas y explicaciones) respeta la ortografía del español, con todas sus tildes: "Sí, es correcta" (no "Si, es correcta"), "más", "qué", "cuál", "está".

${notacion ?? BLOQUE_LATEX}

${buildTypeInstructions(questionTypes, questionMix, questionCount, sinCalculo === true)}`

  const userPrompt = `Genera ${questionCount} preguntas para: ${subject}

UBICACIÓN EN EL PROGRAMA (referencia de nivel y contexto):
${curriculum}

MODO: ${modeDescription}

TEMAS SELECCIONADOS — ÚNICO ALCANCE DEL CUESTIONARIO:
${topicsText}

REGLA DE ALCANCE (obligatoria):
- Cada pregunta evalúa exclusivamente uno de los TEMAS SELECCIONADOS.
- NO preguntes sobre otros temas del programa, aunque sean de la misma unidad o estén relacionados con los seleccionados.
- Las preferencias pedagógicas del docente indican CÓMO preguntar (enfoque, tono, tipo de situación), no agregan temas: aplicá ese enfoque a los temas seleccionados.
- En "topicName" copiá textualmente el nombre del tema seleccionado que evalúa la pregunta.

${previousNote}
${pedagogyNote}

IMPORTANTE: Responde SOLO JSON válido comenzando con { y terminando con }`

  try {
    const { object, usage } = await generateObject({
      model: modelo ?? modeloPara('generar_cuestionario', { alRespaldo }).modelo,
      schema: quizSchema,
      schemaName: 'quizQuestions',
      schemaDescription: `Objeto JSON con exactamente ${questionCount} preguntas, cada una con los campos correspondientes a su "type" (${questionTypes.join(', ')}).`,
      experimental_repairText: repairQuizJson,
      system: systemPrompt,
      prompt: userPrompt,
      maxOutputTokens: 8000,
      temperature: 0.3,
      ...(abortSignal ? { abortSignal } : {}),
    })
    onUsage?.(usage)

    return normalizeQuestionSetLogicalNotation(object.questions)
  } catch (primaryError: unknown) {
    // LS409: lo que gastó la llamada que falló (un corte por `length` gasta lo mismo que una que sale bien).
    const usoDelPrimero = usoDelError(primaryError)
    if (usoDelPrimero) onUsage?.(usoDelPrimero)
    // El alumno no ve nada raro: el fallback suele salvar la generación. Pero
    // cada vez que esto pasa se paga el doble de tokens y baja la calidad, así
    // que un pico acá es la señal de que cambió el modelo o el prompt.
    captureAiSchemaFailure(primaryError, {
      endpoint: '/api/generate-quiz',
      fallback: 'generateText',
      nivel,
      subject,
      uso: 'generar_cuestionario',
    })
    // BA3: si la IA no responde (los dos proveedores, o el único que hay), reintentar con generateText no sirve:
    // sale el mismo error y la ruta lo traduce en «La IA no responde ahora».
    if (esIaNoDisponibleTipado(primaryError) || esFalloDelProveedor(primaryError)) throw primaryError
    if (partido && cortePorLargo(primaryError)) {
      const corte = datosDeCorte(primaryError)
      throw new ErrorTopeDeSalida({ tokensDeSalida: corte.tokensDeSalida, tokensDeRazonamiento: corte.tokensDeRazonamiento })
    }
    console.warn('[generateObject] Primary parse failed, retrying with generateText:', primaryError instanceof Error ? primaryError.message : primaryError)
    {
      const corte = datosDeCorte(primaryError)
      if (corte.finishReason || corte.tokensDeSalida !== undefined) console.warn(`[generateObject] finishReason=${corte.finishReason ?? '?'} tokensDeSalida=${corte.tokensDeSalida ?? '?'} tokensDeRazonamiento=${corte.tokensDeRazonamiento ?? '?'}`)
    }

    let rawText = ''
    let corteDelTexto: ReturnType<typeof datosDeCorte> = {}
    for (let retryAttempt = 0; retryAttempt < 2; retryAttempt++) {
      try {
        const response = await generateText({
          model: modelo ?? modeloPara('generar_cuestionario', { alRespaldo }).modelo,
          system: systemPrompt,
          prompt: userPrompt,
          maxOutputTokens: 8000,
          temperature: 0.2,
          ...(abortSignal ? { abortSignal } : {}),
        })
        rawText = response.text
        corteDelTexto = datosDeCorte(response)
        onUsage?.(response.usage)
        break
      } catch (textGenErr) {
        const usoDelTexto = usoDelError(textGenErr)
        if (usoDelTexto) onUsage?.(usoDelTexto)
        console.warn(`[generateText] Attempt ${retryAttempt + 1} failed:`, errorParaLog(textGenErr))
        if (retryAttempt === 1) throw textGenErr
      }
    }

    if (!rawText.trim()) {
      console.warn(`[generateText] salida vacía: finishReason=${corteDelTexto.finishReason ?? '?'} tokensDeSalida=${corteDelTexto.tokensDeSalida ?? '?'} tokensDeRazonamiento=${corteDelTexto.tokensDeRazonamiento ?? '?'}`)
      if (corteDelTexto.finishReason === 'length') throw new ErrorTopeDeSalida({ tokensDeSalida: corteDelTexto.tokensDeSalida, tokensDeRazonamiento: corteDelTexto.tokensDeRazonamiento })
    }

    const text = cleanGeminiResponse(rawText)

    const repaired = await repairQuizJson({ text, error: undefined as unknown as Parameters<RepairTextFunction>[0]['error'] })

    const jsonCandidate = repaired ?? extractFirstJsonObject(text)

    if (!jsonCandidate) {
      console.error('[fallback] Could not extract JSON after repair and extraction')
      console.error('[fallback] Cleaned response:', largoParaLog(text))
      throw new Error('No object generated: could not parse the response.')
    }


    let parsed: { questions?: unknown }
    try {
      parsed = JSON.parse(jsonCandidate)
    } catch (parseErr: unknown) {
      const errorDeParseo = parseErr as { message?: string; pos?: number }
      console.error('[JSON.parse] ✗ Failed:', errorDeParseo.message)
      console.error('[JSON.parse] Error at position:', errorDeParseo.pos)
      throw new Error('No object generated: could not parse the response.')
    }

    // Lenient validation - ensure we have a questions array
    if (!parsed.questions || !Array.isArray(parsed.questions)) {
      console.error('[validation] ✗ Missing or invalid questions array')
      throw new Error('No object generated: invalid quiz schema.')
    }


    if (parsed.questions.length === 0) {
      console.error('[validation] ✗ Empty questions array')
      throw new Error('No object generated: empty questions array.')
    }

    // Validate with lenient schema
    const validated = quizSchema.safeParse(parsed)
    if (!validated.success) {
      const errors = validated.error.issues.map(i => `${i.path.join('.')} - ${i.message}`).join('; ')
      console.error('[Zod validation] ✗ Failed on', validated.error.issues.length, 'issue(s)')
      console.error('[Zod validation] Errors:', errors.substring(0, 500))

      // If only some questions are invalid, try to use valid ones. This is a
      // last-resort text-repair path (primary generateObject + JSON repair
      // both failed) — a missing "type" here defaults to multiple_choice,
      // since that's the only type in practice until questionTypes carries
      // more than one entry through a real caller.
      if (parsed.questions && Array.isArray(parsed.questions)) {
        const validQuestions = (parsed.questions as PreguntaCruda[])
          .map((q): PreguntaCruda => ({ ...q, type: q.type || 'multiple_choice' }))
          .filter((q) => {
            if (!q.question || !q.explanation) return false
            switch (q.type) {
              case 'multiple_choice':
                return Array.isArray(q.options) && q.options.length > 0 && typeof q.correctAnswer === 'number'
              case 'true_false':
                return typeof q.correctAnswer === 'boolean'
              case 'numeric':
                return typeof q.correctAnswer === 'number'
              case 'short_answer':
                return Array.isArray(q.acceptedAnswers) && q.acceptedAnswers.length > 0
              case 'multiple_response':
                return Array.isArray(q.options) && q.options.length > 1 && Array.isArray(q.correctAnswers) && q.correctAnswers.length > 0
              case 'matching':
                return Array.isArray(q.pairs) && q.pairs.length > 0
              case 'ordering':
                return Array.isArray(q.items) && q.items.length > 1
              case 'gapselect':
              case 'ddwtos':
                return typeof q.text === 'string' && Array.isArray(q.choices) && q.choices.length > 0
              case 'missing_word':
                return typeof q.text === 'string' && Array.isArray(q.options) && typeof q.correctAnswer === 'number'
              case 'calculated':
                return typeof q.formula === 'string' && Array.isArray(q.variables)
              case 'essay':
                return Array.isArray(q.rubrica)
              default:
                return false
            }
          })

        if (validQuestions.length > 0) {
          console.warn(`[Zod validation] ⚠ Using ${validQuestions.length}/${parsed.questions.length} valid questions`)
          const normalizedValidQuestions = validQuestions.map((q, idx: number) => ({
            ...q,
            id: q.id || `q${idx + 1}`,
            topic: q.topic || 'unknown',
            topicName: q.topicName || 'Unknown Topic',
            correctAnswer: q.type === 'multiple_choice' || q.type === 'numeric' ? Number(q.correctAnswer) : q.correctAnswer,
          }))

          return normalizeQuestionSetLogicalNotation(normalizedValidQuestions as unknown as GeneratedQuestion[])
        }
      }

      throw new Error('No object generated: invalid quiz schema.')
    }

    return normalizeQuestionSetLogicalNotation(validated.data.questions)
  }
}

export { TOPE_POR_LLAMADA, repartirEnLlamadas }

/** Reparte una cuota entera entre las llamadas, de a una por vez, sin pasar del tamaño de cada una. */
function repartirCuotaEnLlamadas(cuota: number, partes: readonly number[]): number[] {
  const cuotas = partes.map(() => 0)
  let resto = Math.max(0, cuota)
  let avanzo = true
  while (resto > 0 && avanzo) {
    avanzo = false
    for (let i = 0; i < partes.length && resto > 0; i++) {
      if (cuotas[i] < partes[i]) {
        cuotas[i]++
        resto--
        avanzo = true
      }
    }
  }
  return cuotas
}

/** Un corte, un parseo o una caída pasajera se reintentan en ESA llamada; que la IA no esté o el cliente se haya ido, no. */
function sePuedeReintentarLaLlamada(error: unknown): boolean {
  if (esIaNoDisponibleTipado(error) || esFalloDelProveedor(error)) return false
  if (error instanceof Error && error.name === 'AbortError') return false
  return true
}

/** LS409b · Lo mínimo que tiene que quedar de plazo para abrir un reintento (si no, se falla ya y la ruta responde a tiempo). */
export const MARGEN_MINIMO_DE_REINTENTO_MS = 20_000

type PedidoDeTanda = Parameters<typeof generateQuizBatchWithFallback>[0] & {
  /** LS409b · El instante (ms) en que ya no hay tiempo (la ruta tiene `maxDuration`). Sin esto, no hay plazo global: como siempre. */
  hasta?: number
}

async function generateQuizBatch({ hasta, ...params }: PedidoDeTanda): Promise<GeneratedQuestion[]> {
  // El plazo global corta lo que siga en vuelo cuando se acaba (junto con el corte del cliente, si lo hay).
  const delPlazo = hasta !== undefined ? AbortSignal.timeout(Math.max(1, hasta - Date.now())) : undefined
  const delCliente = params.abortSignal
  const partes = repartirEnLlamadas(params.questionCount)
  if (partes.length === 1) {
    const corte = delPlazo && delCliente ? AbortSignal.any([delPlazo, delCliente]) : (delPlazo ?? delCliente)
    return generateQuizBatchWithFallback(corte ? { ...params, abortSignal: corte } : params)
  }

  // Un corte por reparto: si una parte falla de forma definitiva, las hermanas se abortan (no siguen gastando).
  const control = new AbortController()
  const fuentes = [control.signal, ...(delPlazo ? [delPlazo] : []), ...(delCliente ? [delCliente] : [])]
  const señal = AbortSignal.any(fuentes)
  let primerError: { error: unknown } | null = null

  const cuotas = repartirCuotaEnLlamadas(params.cuotaOrientacion ?? 0, partes)
  // LS409c: la mezcla por tipo se calcula UNA vez sobre el total y se reparte entre las partes (cada una recibe sus conteos exactos).
  const mezclas = repartirMezclaEnPartes(params.questionMix, params.questionCount, partes)
  const hayMargen = (duracionMs: number) => hasta === undefined || hasta - Date.now() > Math.max(MARGEN_MINIMO_DE_REINTENTO_MS, duracionMs)
  /** Una llamada con su reintento propio: si cortó por `length` se parte en dos (más corta entra); si no, se repite una vez. */
  const pedir = async (cantidad: number, cuota: number, numero: number, de: number, conteo: QuestionTypeMix | undefined, esReintento = false): Promise<GeneratedQuestion[]> => {
    const nota = `\n\nEste pedido es la parte ${numero} de ${de} de un cuestionario más grande que se arma en partes: elegí situaciones, casos y números poco obvios para no repetir lo que las otras partes van a plantear.`
    const inicio = Date.now()
    try {
      // Una parte pide sólo los tipos que le tocan (ninguno en cero como obligatorio) y con sus conteos exactos.
      const tiposDeLaParte = conteo ? params.questionTypes.filter((tipo) => (conteo[tipo] ?? 0) > 0) : params.questionTypes
      return await generateQuizBatchWithFallback({
        ...params,
        questionCount: cantidad,
        cuotaOrientacion: cuota,
        previousNote: `${params.previousNote}${nota}`,
        abortSignal: señal,
        partido: true,
        ...(conteo && tiposDeLaParte.length > 0 ? { questionTypes: tiposDeLaParte, questionMix: conteo } : {}),
      })
    } catch (error) {
      if (esReintento || señal.aborted || !sePuedeReintentarLaLlamada(error)) throw error
      const duracion = Date.now() - inicio
      const partir = cortePorLargo(error) && cantidad > 1
      // Sin margen para otra llamada (una mitad tarda ~la mitad) no se reintenta: se falla ya.
      if (!hayMargen(partir ? duracion / 2 : duracion)) {
        console.warn(`[generate-quiz] La parte ${numero}/${de} falló y no queda plazo para reintentarla.`)
        throw error
      }
      console.warn(`[generate-quiz] La parte ${numero}/${de} (${cantidad} preguntas) falló, se reintenta sola:`, errorParaLog(error))
      if (partir) {
        const mitad = Math.ceil(cantidad / 2)
        const cuotaA = Math.min(cuota, mitad)
        const mezclaMitades = conteo ? repartirConteos(conteo, [mitad, cantidad - mitad]) : [undefined, undefined]
        return (await juntar([
          () => pedir(mitad, cuotaA, numero, de, mezclaMitades[0], true),
          () => pedir(cantidad - mitad, cuota - cuotaA, numero, de, mezclaMitades[1], true),
        ])).flat()
      }
      return pedir(cantidad, cuota, numero, de, conteo, true)
    }
  }
  /**
   * Corre las tareas a la vez y devuelve cuando TERMINARON TODAS (todo uso queda anotado antes de que la ruta cierre la fila).
   * Si una falla de forma definitiva, aborta a las demás y se relanza ESE error, no el de las abortadas.
   */
  const juntar = async (tareas: Array<() => Promise<GeneratedQuestion[]>>): Promise<GeneratedQuestion[][]> => {
    const resultados = await Promise.allSettled(
      tareas.map((t) =>
        t().catch((error) => {
          primerError ??= { error }
          control.abort()
          throw error
        }),
      ),
    )
    const fallo = resultados.find((r): r is PromiseRejectedResult => r.status === 'rejected')
    if (fallo) throw (primerError as { error: unknown } | null)?.error ?? fallo.reason
    return resultados.map((r) => (r as PromiseFulfilledResult<GeneratedQuestion[]>).value)
  }
  return (await juntar(partes.map((cantidad, i) => () => pedir(cantidad, cuotas[i], i + 1, partes.length, mezclas?.[i])))).flat()
}

/** Una pregunta del texto de la IA, antes de que Zod la valide: sin garantías sobre sus campos. */
type PreguntaCruda = Record<string, unknown>

function interleaveQuestions(teoricoQuestions: GeneratedQuestion[], practicoQuestions: GeneratedQuestion[], total: number) {
  const mixed: GeneratedQuestion[] = []
  const maxLength = Math.max(teoricoQuestions.length, practicoQuestions.length)

  for (let i = 0; i < maxLength && mixed.length < total; i++) {
    if (teoricoQuestions[i]) mixed.push(teoricoQuestions[i])
    if (practicoQuestions[i] && mixed.length < total) mixed.push(practicoQuestions[i])
  }

  return mixed.slice(0, total)
}

function buildCurriculumFromUnits(subject: string, units: QuizSubjectUnit[]): string {
  if (!units || units.length === 0) {
    return `Materia: ${subject}`
  }

  const unitsText = units
    .map((unit) => {
      const topicsText = unit.topics
        ?.map((topic) => `  - ${topic.name}`)
        .join('\n') || ''
      return `${unit.name}:\n${topicsText}`
    })
    .join('\n\n')

  return `PROGRAMA DE ${subject.toUpperCase()}:\n\n${unitsText}`
}

/** Lo que el programa de cátedra le aporta al prompt, en una sola consulta. */
interface CurriculumPedagogy {
  contextoProfesional?: ContextoProfesionalCarrera
  /** Suma de las mezclas de las unidades elegidas. Ver lib/question-mix.ts. */
  questionMix?: QuestionTypeMix
}

/**
 * Trae de `curriculum` lo que las unidades elegidas declaran sobre cómo evaluar:
 * la aplicación profesional (migración 022) y la mezcla de tipos de pregunta
 * (migración 023).
 *
 * Cada campo devuelve `undefined` —y no un objeto vacío— cuando no aplica, para
 * que el prompt omita la sección entera en vez de inyectar un encabezado sin
 * contenido. No aplica nada en tres casos: nivel distinto de Superior, carrera
 * ausente (el flujo de "subí tu programa" no tiene fila en curriculum), o un
 * programa que no declara nada en ninguna de sus unidades.
 *
 * Las dos cosas se leen del servidor y no se aceptan del body a propósito: son
 * texto y proporciones que entran al system prompt, y leyéndolas de `curriculum`
 * queda garantizado que lo que pide el prompt es lo que declara el programa de
 * cátedra, sin desactualizarse cuando el programa cambia.
 *
 * Una falla de base acá no puede tumbar la generación: sin esto el cuestionario
 * sale genérico y parejo, que es exactamente el comportamiento previo.
 */
async function loadCurriculumPedagogy({
  nivel,
  grado,
  materia,
  carrera,
  ejes,
}: {
  nivel?: string
  grado?: string
  materia: string
  carrera: string
  ejes: string[]
}): Promise<CurriculumPedagogy> {
  if (nivel !== 'Superior' || !carrera || !grado || ejes.length === 0) return {}

  try {
    const rows = (await sql`
      SELECT eje, contexto_profesional, tipos_pregunta_sugeridos
      FROM curriculum
      WHERE nivel   = 'Superior'
        AND carrera = ${carrera}
        AND grado   = ${grado}
        AND materia = ${materia}
        AND eje     = ANY(${ejes})
        AND (contexto_profesional IS NOT NULL OR tipos_pregunta_sugeridos IS NOT NULL)
      ORDER BY id
    `) as { eje: string; contexto_profesional: unknown; tipos_pregunta_sugeridos: unknown }[]

    const unidades = rows.flatMap((row) => {
      const value = row.contexto_profesional
      if (typeof value !== 'object' || value === null || Array.isArray(value)) return []

      const record = value as Record<string, unknown>
      const aplicacion = typeof record.aplicacion === 'string' ? record.aplicacion.trim() : ''
      if (!aplicacion) return []

      const herramientas = Array.isArray(record.herramientas)
        ? record.herramientas.filter((item): item is string => typeof item === 'string')
        : []

      return [{ eje: row.eje, aplicacion, herramientas }]
    })

    const mixes = rows
      .map((row) => parseQuestionTypeMix(row.tipos_pregunta_sugeridos))
      .filter((mix): mix is QuestionTypeMix => mix !== undefined)

    return {
      contextoProfesional: unidades.length > 0 ? { carrera, unidades } : undefined,
      questionMix: mergeQuestionTypeMixes(mixes),
    }
  } catch (error) {
    captureRouteFailure(error instanceof Error ? error : new Error(String(error)), {
      endpoint: '/api/generate-quiz',
      operation: 'loadCurriculumPedagogy',
    })
    return {}
  }
}

/**
 * Unidad del programa tal como la manda el cliente.
 *
 * Todo opcional y `unknown` adentro porque viene del body sin validar: el único
 * consumidor es `buildCurriculumFromUnits`, que ya trata cada campo como
 * sospechoso. Tipar esto no valida nada — hace visible qué se espera.
 */
export interface QuizSubjectUnit {
  name?: unknown
  topics?: { name?: unknown }[]
}

/** Lo que la ruta necesita saber del cuerpo, ya normalizado. */
export interface QuizRequestParams {
  subject: string
  subjectUnits: QuizSubjectUnit[]
  topics: { id: string; name: string }[]
  mode: string
  previousQuestionIds?: string[]
  previousQuestions: { question?: string }[]
  pedagogyContext?: string
  questionCount: number
  nivel?: string
  grado?: string
  carrera: string
  difficulty: string
  /**
   * Sólo lo que el llamador pidió explícitamente; vacío si no pidió nada. El
   * tipo final lo decide `generateQuiz` una vez leído el currículum.
   */
  explicitQuestionTypes: QuestionType[]
  /**
   * Motivo por el que el docente rechazó la pregunta que se está reemplazando.
   * Sólo lo manda la regeneración de UNA pregunta; es efímero y no se guarda en
   * el programa. Ver el bloque que lo usa en generateQuiz.
   */
  rejectionNote?: string
  /**
   * J3: la materia del docente para la que se genera. La ruta la usa para
   * buscar las fichas de los alumnos de ese grupo; no viaja a la IA.
   */
  teacherProgramId?: number
  /**
   * J3: lo pedagógico de esas fichas. Lo carga la ruta en el servidor, NUNCA
   * sale del cuerpo de la request.
   */
  perfilAlumnos?: PerfilAlumnos | null
  /**
   * O8: los últimos pulgares abajo del docente en esta materia ("Evitá
   * esto"). Los carga la ruta en el servidor, NUNCA salen del cuerpo.
   */
  evitar?: PreguntaAEvitar[]
  /**
   * Ronda T · A4: el área, si quien llama ya la sabe. Si no, `generateQuiz`
   * la lee del programa (`teacherProgramId`) o la infiere de la materia.
   */
  area?: AreaId
  /**
   * Ronda T · A4: los `explicitQuestionTypes` son un valor por defecto del
   * código (el diagnóstico), no una elección de una persona: no habilitan
   * `numeric` en lo conceptual.
   */
  tiposPorDefecto?: boolean
  /**
   * Ronda U · U1: los tipos que esta request tiene que garantizar (al menos
   * una pregunta de cada uno). El mixto que arma el navegador pide cada mitad
   * por separado y reparte los tipos entre las dos (`repartirEntreMitades`);
   * sin esto, se garantizan los `explicitQuestionTypes`.
   */
  tiposAGarantizar?: QuestionType[]
  /** L59 (K3) · Los únicos tipos que pueden salir (sin pase). Lo pone la ruta en el servidor, NUNCA sale del cuerpo. */
  soloTipos?: readonly QuestionType[]
}

export type ResolveQuizRequestResult =
  | { ok: true; params: QuizRequestParams }
  | { ok: false; error: string }

/**
 * Normaliza el cuerpo de la request.
 *
 * Va separado de `generateQuiz` porque la ruta necesita el `nivel` resuelto
 * ANTES de llamar al guard: el mensaje de corte por límite le habla distinto a
 * un chico de primaria que a un estudiante de terciario. Todo lo de acá es
 * parseo puro y no cuesta un token.
 */
const TOPES_DE_ENTRADA = { texto: 300, contexto: 20_000, temas: 200, previas: 300, idsPrevios: 500, jsonGrande: 300_000 } as const

/** LS289: true si algo de lo que llega del cliente al prompt pasa su tope. Lo que no es del tipo esperado lo trata el resto. */
function excedeElTopeDeEntrada(c: {
  subject: unknown
  topics: unknown
  pedagogyContext: unknown
  previousQuestions: unknown
  previousQuestionIds: unknown
  subjectUnits: unknown
  carrera: unknown
}): boolean {
  const largo = (v: unknown) => (typeof v === 'string' ? v.length : 0)
  const json = (v: unknown) => JSON.stringify(v ?? null).length
  if (largo(c.subject) > TOPES_DE_ENTRADA.texto || largo(c.carrera) > TOPES_DE_ENTRADA.texto) return true
  if (largo(c.pedagogyContext) > TOPES_DE_ENTRADA.contexto) return true
  if (Array.isArray(c.topics)) {
    if (c.topics.length > TOPES_DE_ENTRADA.temas) return true
    if (c.topics.some((t) => largo((t as { name?: unknown } | null)?.name) > TOPES_DE_ENTRADA.texto)) return true
  }
  if (Array.isArray(c.previousQuestions) && c.previousQuestions.length > TOPES_DE_ENTRADA.previas) return true
  if (Array.isArray(c.previousQuestionIds) && c.previousQuestionIds.length > TOPES_DE_ENTRADA.idsPrevios) return true
  return json(c.previousQuestions) > TOPES_DE_ENTRADA.jsonGrande || json(c.subjectUnits) > TOPES_DE_ENTRADA.jsonGrande
}

export function resolveQuizRequest(body: unknown): ResolveQuizRequestResult {
  // `unknown` en la firma y el ensanche acá: el cuerpo llega de la red y no
  // está validado. El cast no promete que los campos tengan el tipo declarado
  // —abajo se los sigue tratando con `Number()`, `Array.isArray` y
  // `typeof`— pero deja escrito en un solo lugar qué campos se leen.
  const {
    subject,
    subjectUnits = [],
    topics,
    mode,
    previousQuestionIds,
    previousQuestions,
    pedagogyContext,
    questionCount: rawQuestionCount,
    nivel: rawNivel,
    grado: rawGrado,
    carrera: rawCarrera,
    difficulty: rawDifficulty,
    questionTypes: rawQuestionTypes,
    tiposAGarantizar: rawTiposAGarantizar,
  } = (body ?? {}) as {
    // subject, topics y mode van NO opcionales a propósito, y es una deuda
    // hecha visible: el código de abajo los usa sin chequear y `QuizRequestParams`
    // los declara requeridos, así que la suposición ya existía — el `any`
    // anterior sólo la escondía. Tiparlos como opcionales acá obliga a decidir
    // qué pasa cuando faltan, y eso cambia comportamiento: hay 29 tests de
    // caracterización que fijan el actual. Validarlos es trabajo aparte.
    subject: string
    subjectUnits?: QuizSubjectUnit[]
    topics: { id: string; name: string }[]
    mode: string
    previousQuestionIds?: string[]
    previousQuestions?: { question?: string }[]
    pedagogyContext?: string
    questionCount?: unknown
    nivel?: string
    grado?: string
    carrera?: unknown
    difficulty?: string
    questionTypes?: unknown
    tiposAGarantizar?: unknown
  }

  // LS289: tope de entrada de lo que va al prompt (el costo de una llamada crece con lo que el cliente manda).
  if (excedeElTopeDeEntrada({ subject, topics, pedagogyContext, previousQuestions, previousQuestionIds, subjectUnits, carrera: rawCarrera })) {
    return { ok: false, error: TOPES.pedidoGrande }
  }

  // L68-1: nivel, año y dificultad también van al prompt, y también tienen tope.
  if (![rawNivel, rawGrado, rawDifficulty].every((v) => textoDentroDelLargo(v, LARGOS_DEL_PEDIDO.nivelOGrado))) {
    return { ok: false, error: TOPES.pedidoGrande }
  }

  // LS365: sin materia, temas o modo no hay qué generar (`{}` pasaba, abría un uso de IA y recién después fallaba al recorrer los temas).
  // L68-1: una lista de temas vacía, un tema sin nombre o un modo en blanco son lo mismo que no mandarlos.
  if (typeof subject !== 'string' || subject.trim() === '' || typeof mode !== 'string' || mode.trim() === '' || !Array.isArray(topics) || topics.length === 0 || !topics.every((t) => typeof t === 'object' && t !== null && typeof t.name === 'string' && t.name.trim() !== '')) {
    return { ok: false, error: 'Faltan la materia, los temas o el modo.' }
  }

  const parsedQuestionCount = Number(rawQuestionCount)
  const questionCount = Number.isInteger(parsedQuestionCount) && parsedQuestionCount >= 1 ? parsedQuestionCount : 10

  if (questionCount < 1 || questionCount > 50) {
    return { ok: false, error: 'La cantidad de preguntas debe estar entre 1 y 50.' }
  }

  // Lo que el llamador pidió explícitamente. Puede quedar vacío: el default no
  // se aplica acá porque depende de lo que declare el currículum, que se lee de
  // la base dentro de `generateQuiz`. La precedencia completa está documentada
  // en `resolveQuestionTypes`.
  const explicitQuestionTypes: QuestionType[] = Array.isArray(rawQuestionTypes)
    ? rawQuestionTypes.filter((t: unknown): t is QuestionType => QUESTION_TYPE_VALUES.includes(t as QuestionType))
    : []

  let nivel = rawNivel
  let grado = rawGrado
  let difficulty = rawDifficulty || 'intermedio'

  if (typeof pedagogyContext === 'string') {
    if (!nivel) {
      const matchNivel = pedagogyContext.match(/Nivel:\s*([a-zA-Záéíóúñ]+)/i)
      if (matchNivel && matchNivel[1]) nivel = matchNivel[1]
    }
    if (!grado) {
      // Stop at a newline or a pipe: callers send this context either as one
      // pipe-separated line (practicar) or as several labelled lines
      // (pedagogyProfileToContext). Matching across newlines swallowed every
      // following label into "grado" and poisoned the prompt with a 4-line blob.
      const matchGrado = pedagogyContext.match(/Grado(?:\/Año)?:\s*([^\n|]+)/i)
      if (matchGrado && matchGrado[1].trim()) grado = matchGrado[1].trim()
    }
    if (!rawDifficulty) {
      const matchDiff = pedagogyContext.match(/Dificultad:\s*([a-zA-Záéíóúñ]+)/i)
      if (matchDiff && matchDiff[1]) {
        const diffVal = matchDiff[1].toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        if (['basico', 'intermedio', 'avanzado'].includes(diffVal)) {
          difficulty = diffVal
        }
      }
    }
  }

  return {
    ok: true,
    params: {
      subject,
      subjectUnits,
      topics,
      mode,
      previousQuestionIds,
      previousQuestions: Array.isArray(previousQuestions) ? previousQuestions : [],
      pedagogyContext,
      questionCount,
      nivel,
      grado,
      carrera: typeof rawCarrera === 'string' ? rawCarrera.trim() : '',
      difficulty,
      explicitQuestionTypes,
      ...(teacherProgramIdDe(body) ? { teacherProgramId: teacherProgramIdDe(body) } : {}),
      ...(Array.isArray(rawTiposAGarantizar)
        ? {
            tiposAGarantizar: rawTiposAGarantizar.filter(
              (t: unknown): t is QuestionType => QUESTION_TYPE_VALUES.includes(t as QuestionType) && explicitQuestionTypes.includes(t as QuestionType),
            ),
          }
        : {}),
    },
  }
}

/** J3: la materia del docente, si el cuerpo la trae y es un id válido. */
function teacherProgramIdDe(body: unknown): number | undefined {
  const valor = Number((body as { teacherProgramId?: unknown } | null)?.teacherProgramId)
  return Number.isInteger(valor) && valor > 0 ? valor : undefined
}

/**
 * Precedencia de tipos de pregunta.
 *
 * `tipos_pregunta_sugeridos` es un DEFAULT, no un candado — la columna dice
 * "sugeridos" y el comportamiento tiene que coincidir:
 *
 *   1. Lo que el llamador pidió explícitamente (el alumno destildó tipos en el
 *      selector, o el docente armó el cuestionario con los que quiso).
 *   2. Lo que sugiere el programa de cátedra para las unidades elegidas.
 *   3. multiple_choice, el default histórico para todo llamador sin nada de
 *      lo anterior.
 *
 * El paso 2 es el que corrige a los llamadores que hoy caen al 3 sin haber
 * elegido nada: sin él, un cuestionario de aula sigue saliendo 100% opción
 * múltiple aunque el programa pida lo contrario.
 */
function resolveQuestionTypes(
  explicitQuestionTypes: QuestionType[],
  suggestedMix: QuestionTypeMix | undefined
): QuestionType[] {
  if (explicitQuestionTypes.length > 0) return explicitQuestionTypes

  const suggested = questionTypesFromMix(suggestedMix)
  return suggested.length > 0 ? suggested : ['multiple_choice']
}

/**
 * Ronda U · U4 — Para medir (y para la salud del sistema, Y1): cada tanda que
 * devuelve el modelo, tal cual, y cada pregunta descartada con su motivo.
 * Nunca cambia lo que se genera.
 */
export interface ObservadorDeGeneracion {
  tanda?: (preguntas: readonly Record<string, unknown>[]) => void
  descarte?: (pregunta: Record<string, unknown>, motivo: MotivoDeDescarte) => void
}

/** Por qué se descartó una pregunta al generar. */
export type MotivoDeDescarte =
  | 'tipo-no-pedido'
  | `forma:${string}`
  | `calidad:${ProblemaDeCalidad}`
  | `area:${string}`
  | 'tipo-incoherente'
  | 'numerica-conceptual'
  | 'mas-de-un-valor'
  | 'repetida'
  /** AU6b: dos opciones con el mismo valor (7/12 y 7/12, 6/8 y 9/12): la pregunta tendría dos correctas. */
  | 'opciones_equivalentes'
  /** AU6b: la misma plantilla con otros números dentro de una misma generación. */
  | 'plantilla_repetida'
  /** AS0: la clave no pasó el verificador, ni la pregunta rehecha. */
  | 'clave_dudosa'
  /** BW0: la consigna pide mirar algo subrayado, en negrita, una imagen o un texto que no está escrito. */
  | 'consigna-sin-formato'
  /** L13.3 · `descartarAntesDeVerificar` la dio por no apta: no se verificó. */
  | `no-apta:${string}`
  /** L13.3 · `firmasDeLasPrevias`: la misma firma numérica que una previa: no se verificó. */
  | 'parecida-a-previa'
  /** L13.3 · Sólo con `descartarAntesDeVerificar`: llegó con el cupo lleno, o quedó de reserva y no hizo falta. */
  | 'sobrante'
  /** L13.3 · Sólo con `descartarAntesDeVerificar`: el verificador venció y la pregunta no se entregó. */
  | 'vencida'
  /** L13.3 · Sólo con `descartarAntesDeVerificar`: sin veredicto por otra causa (falló, se cortó) y no se entregó. */
  | 'sin-veredicto'

export type GenerateQuizResult =
  /**
   * `avisosDeTipos` (U1): los tipos pedidos que no salieron, con el porqué
   * (una calculada en una unidad conceptual, por ejemplo). La interfaz los
   * muestra; el cuestionario igual se arma.
   */
  | { ok: true; questions: GeneratedQuestion[]; avisosDeTipos?: AvisoDeTipo[]; /** AM1: sólo en vivo: las que se pidieron y no llegaron. */ faltan?: number }
  /** No se juntó variedad suficiente. La ruta lo traduce a un 409. */
  | { ok: false; reason: 'insufficient_variety'; message: string }

/**
 * AM1 · Genera en lotes de 3–4 en paralelo y entrega cada pregunta apenas
 * queda validada, con el lugar que le toca en el cuestionario (`indice`).
 */
export interface GeneracionEnParalelo {
  alPregunta: (p: { id: string; indice: number; pregunta: GeneratedQuestion; /** AS0: el verificador no llegó a responder (o falló): sale igual, marcada. */ sinVerificar?: boolean }) => void | Promise<void>
  /** Un aviso para quien genera (un lote caído, preguntas que no validaron). */
  alAviso?: (mensaje: string) => void
}

/**
 * AS0 · El verificador de claves de la generación en vivo. Sin este objeto no se verifica nada
 * (la app lo pasa desde la ruta; `MAESTRIA_MODELO_VERIFICAR_PREGUNTA=ninguno` lo apaga).
 */
/** AS0: lo que se espera a la pregunta rehecha antes de descartar la dudosa. */
const PLAZO_DE_REHECHA_MS = 15_000
/** BE1: lo máximo que se espera, en total, a que el alumno tenga sus preguntas verificadas (el peor caso queda ~30 s). */
const PLAZO_GLOBAL_ALUMNO_MS = 25_000

export interface VerificadorDeClaves {
  /** SÓLO para medir: otro modelo. Sin esto, `modeloPara('verificar_pregunta')`. */
  modelo?: LanguageModel
  esfuerzo?: EsfuerzoIA
  timeoutMs?: number
  /** Plazo de la pregunta rehecha (por defecto 15 s). */
  plazoDeRehechaMs?: number
  /**
   * BE1 · Para el alumno: nunca sale una pregunta «sin verificar». La que el verificador no alcanzó a mirar
   * se retiene (no ocupa lugar, así la reposición pide otra). Sólo si al final no salió NINGUNA se entregan
   * las retenidas, sin marca: una práctica vacía es peor que una con la clave sin confirmar.
   */
  soloVerificadas?: boolean
  /** BE1: con `soloVerificadas`, pasado este plazo desde que arranca la generación no se piden más reposiciones ni rehechas: se entrega lo verificado (por defecto 25 s). */
  plazoGlobalMs?: number
  /** Para probar sin red. */
  llamar?: Llamar
  /** L31 (C466, C467): revisar también las cortas y admitir «depende» en verdadero/falso. Hoy sólo lo pasa el armado del banco. */
  paraElBanco?: boolean
  /** Una vez por llamada del verificador: la ruta la anota en `ai_usage_log` con el uso `verificar_pregunta`. */
  alUso?: (info: { ok: boolean; usage?: AiSdkUsage }) => void
  /** Para medir: el veredicto de cada verificación (la primera y la de la rehecha). */
  alVeredicto?: (info: { pregunta: Record<string, unknown>; estado: string; rehecha: boolean; /** CB0: qué llamada marcó «mal», o `vencido`. */ causa?: 'ciego' | 'coherencia' | 'vencido' | null; /** L31: las aceptadas completas de una corta a la que le faltaban formas. */ aceptadas?: string[] }) => void
}

/**
 * AM1 · El respaldo de UN lote. `generateQuiz` llama a los lotes en paralelo, y
 * cada uno tiene que abrir y cerrar su propia fila de `ai_usage_log`: este
 * envoltorio garantiza que cada cierre se llame una sola vez y que no dependa
 * del orden en que terminen los demás lotes.
 */
export function respaldoPorLote(base: AlRespaldo | undefined): AlRespaldo | undefined {
  if (!base) return undefined
  return async (info) => {
    const alTerminar = await base(info)
    if (typeof alTerminar !== 'function') return alTerminar
    let cerrada = false
    return async (resultado) => {
      if (cerrada) return
      cerrada = true
      await alTerminar(resultado)
    }
  }
}

/**
 * Genera el cuestionario.
 *
 * Lanza cuando la IA falla de verdad: la ruta convierte eso en un 502 y cierra
 * la fila de uso como fallida. NO devuelve preguntas de relleno — eso se probó
 * y llegó a los alumnos como un cuestionario real con todas las preguntas
 * iguales y ninguna respuesta con sentido.
 */
export async function generateQuiz(
  params: QuizRequestParams,
  onUsage?: (usage: AiSdkUsage | undefined) => void,
  observar?: ObservadorDeGeneracion,
  /** Ronda Y · Y4: SÓLO para medir otro modelo. La app nunca lo pasa: el modelo por defecto no cambia. */
  opciones?: { /** BD14: SÓLO para medir (scripts/medir-contexto.ts): la orientación de la carrera sin pasar por `curriculum`. */ contextoProfesional?: ContextoProfesionalCarrera; modelo?: LanguageModel; alRespaldo?: AlRespaldo; enVivo?: GeneracionEnParalelo; /** AS0: verificar las claves antes de emitir (sólo en vivo). */ verificador?: VerificadorDeClaves; /** AM1: si el cliente corta, no se piden más lotes ni reintentos. */ signal?: AbortSignal; /** LS409b: cuánto tiempo hay para TODA la generación (ms). Corta lo que siga en vuelo al vencer y no abre un reintento sin margen. Sin esto, no hay plazo (como siempre). */ plazoMs?: number; /** L13.3: un motivo para descartar ANTES de verificar (se repone como los demás descartes), o `null`. Hoy sólo lo pasa el banco del programa. Con ella, además, el observador recibe lo pagado que se tira (`sobrante`, `vencida`, `sin-veredicto` y la original que se rehízo). */ descartarAntesDeVerificar?: (pregunta: Record<string, unknown>) => string | null; /** L13.3: comparar la firma numérica también contra `previousQuestions` (de un solo tema). Hoy sólo lo pasa el banco del programa. */ firmasDeLasPrevias?: boolean },
): Promise<GenerateQuizResult> {
  const {
    subject,
    subjectUnits,
    topics,
    mode,
    previousQuestionIds,
    previousQuestions,
    pedagogyContext,
    questionCount,
    nivel,
    grado,
    carrera,
    difficulty,
    rejectionNote,
    perfilAlumnos,
    evitar,
    tiposPorDefecto,
    soloTipos,
  } = params
  const permitido = (tipo: QuestionType) => !soloTipos || soloTipos.includes(tipo)
  const explicitQuestionTypes = params.explicitQuestionTypes.filter(permitido)
  const tiposAGarantizar = params.tiposAGarantizar?.filter(permitido)

  const topicsText = topics.map((t: { id: string; name: string }) => `- ${t.name}`).join('\n')
  const previousQuestionList = Array.isArray(previousQuestions) ? previousQuestions : []
  const previousQuestionTexts = previousQuestionList
    .map((question: { question?: string }) => question.question)
    .filter((question: string | undefined): question is string => Boolean(question))
  const previousQuestionFingerprints = new Set(previousQuestionTexts.map(normalizeQuestionText))

  // El aula manda el programa entero; recortarlo a los temas elegidos es lo
  // que evita que el modelo pregunte por los hermanos. Ver lib/quiz-scope.ts.
  const scopedUnits = scopeUnitsToTopics(Array.isArray(subjectUnits) ? subjectUnits : [], topics ?? [])
  const curriculum = buildCurriculumFromUnits(subject, scopedUnits)

  // Ronda T · A4: el área manda el rol, qué significa cada modo, la mezcla de
  // tipos y la notación (lib/areas.ts). Del programa si hay materia del
  // docente; si no, inferida de la materia.
  const areaCtx = await areaParaGenerar({
    area: params.area,
    teacherProgramId: params.teacherProgramId,
    subject,
    carrera,
    unidades: (Array.isArray(scopedUnits) ? scopedUnits : []) as never[],
    temas: topics ?? [],
  })
  const specialistRole = rolDeLaGeneracion(areaCtx, subject)
  // X3: en temas de funciones (con LaTeX completo), la IA puede sumar un gráfico.
  const conGraficos = areaCtx.bloques.latex && !areaCtx.bloques.latexSoloNumeros && temasDeFunciones((topics ?? []).map((t: { name?: string }) => String(t?.name ?? t)))
  const notacion = [bloqueDeNotacion(areaCtx.bloques), conGraficos ? BLOQUE_GRAFICO : ''].filter(Boolean).join('\n\n')
  const sinCalculo = areaCtx.caracteres.every((c) => c === 'conceptual')
  const numericaAMano = !tiposPorDefecto && explicitQuestionTypes.includes('numeric')

  // Lo que declara el programa de cátedra: contexto profesional (migración 022)
  // y mezcla sugerida de tipos de pregunta (migración 023).
  const { contextoProfesional, questionMix: suggestedMix } = opciones?.contextoProfesional ? { contextoProfesional: opciones.contextoProfesional, questionMix: undefined } : await loadCurriculumPedagogy({
    nivel,
    grado,
    materia: subject,
    carrera,
    ejes: Array.isArray(scopedUnits)
      ? scopedUnits
          .map((unit: { name?: unknown }) => (typeof unit?.name === 'string' ? unit.name : ''))
          .filter((name: string) => name.length > 0)
      : [],
  })

  // O3: con qué unidades y temas se genera, para la persona de didáctica.
  const contenido = {
    unidades: (Array.isArray(scopedUnits) ? scopedUnits : [])
      .map((unit: { name?: unknown }) => (typeof unit?.name === 'string' ? unit.name : ''))
      .filter((name: string) => name.length > 0),
    temas: (topics ?? []).map((t: { name?: unknown }) => (typeof t?.name === 'string' ? t.name : '')).filter(Boolean),
  }

  // Ronda T · A4: la mezcla de cada modo sale del programa de cátedra si lo
  // declara; si no, del área. Siempre con el tope del 50 % (limitarMezcla).
  const modoDeLaTanda: Modo = mode === 'teorico' || mode === 'practico' ? mode : 'mixto'
  const mezclaBase = (modo: Modo) => suggestedMix ?? mezclaDelArea(areaCtx, modo)

  // Sin tipos pedidos: los de la mezcla (programa de cátedra o área). `numeric`
  // sólo si alguna unidad es cuantitativa o si una persona la tildó a mano.
  // U1: tampoco `calculated` si todas las unidades son conceptuales (A1): no
  // se fuerza, se avisa.
  const tiposDeLaMezcla = sinTiposDeCalculo(
    tiposPermitidos(
      resolveQuestionTypes(explicitQuestionTypes, mezclaBase(modoDeLaTanda === 'teorico' ? 'teorico' : 'practico')),
      areaCtx.caracteres,
      tiposPorDefecto ? [] : explicitQuestionTypes,
    ),
    areaCtx.caracteres,
  )
  const permitidos = tiposDeLaMezcla.filter(permitido)
  const finalQuestionTypes: QuestionType[] = permitidos.length > 0 ? permitidos : ['multiple_choice']

  // La mezcla se recorta a los tipos que finalmente se van a usar y se
  // renormaliza. Un tipo que el usuario tildó y el programa no pondera entra
  // igual; un tipo que el usuario destildó no vuelve por la ventana.
  const mezclaDe = (modo: Modo, tipos: QuestionType[]) => {
    const recortada = restrictQuestionTypeMix(mezclaBase(modo), tipos)
    return recortada ? limitarMezcla(recortada) : undefined
  }
  const questionMix = mezclaDe(modoDeLaTanda === 'mixto' ? 'practico' : modoDeLaTanda, finalQuestionTypes)

  // La tanda teórica no admite `numeric` salvo que sea lo único pedido. Ver
  // `questionTypesForMode`. `mode === 'teorico'` cubre el aula, que pide las
  // dos mitades del mixto por separado; la tanda teórica del mixto de acá
  // abajo usa lo mismo.
  const teoricoQuestionTypes = questionTypesForMode(finalQuestionTypes, 'teorico')
  const teoricoQuestionMix = mezclaDe('teorico', teoricoQuestionTypes)
  const batchQuestionTypes = mode === 'teorico' ? teoricoQuestionTypes : finalQuestionTypes
  const batchQuestionMix = mode === 'teorico' ? teoricoQuestionMix : questionMix

  // Qué significa cada modo en el área: en Antropología, "práctico" es análisis
  // de casos, no ejercicios de cálculo.
  const modeDescription = descripcionDelModo(areaCtx, modoDeLaTanda)
  const seccionArea = seccionDeArea(areaCtx, modoDeLaTanda)

  // Grows as the run collects questions. Rebuilding it before every batch is
  // what stops a retry — or the other half of a "mixto" quiz — from producing
  // the same exercise again: until now the note was frozen at the questions the
  // student had seen in *previous* quizzes, so each batch was blind to what the
  // rest of this very quiz had already asked.
  const askedTexts: string[] = [...previousQuestionTexts]

  /**
   * Lo que el docente escribió al rechazar la pregunta que se está
   * reemplazando. Va SEPARADO de `pedagogyContext`, que describe cómo da la
   * materia en general y viaja a todas las generaciones: esto es sobre una
   * pregunta puntual y se descarta apenas termina esta llamada.
   */
  const rejectionBlock =
    typeof rejectionNote === 'string' && rejectionNote.trim().length > 0
      ? `\n\nEL DOCENTE RECHAZÓ LA PREGUNTA ANTERIOR SOBRE ESTE TEMA. Motivo, en sus palabras:
"${rejectionNote.trim()}"

Generá una pregunta que NO tenga ese problema. El motivo describe qué corregir,
no de qué tratar: el tema y el tipo de pregunta no cambian.`
      : ''

  // O8: lo que el docente marcó con pulgar abajo en esta materia.
  const evitarBlock = seccionEvitar(evitar ?? [])

  const buildPreviousNote = () => {
    if (askedTexts.length === 0) {
      const base =
        previousQuestionIds && previousQuestionIds.length > 0 ? 'Genera preguntas diferentes a las anteriores.' : ''
      return base + rejectionBlock + evitarBlock
    }
    return `NO repitas ni reformules ninguna de estas preguntas (ya fueron usadas):
${askedTexts.map((question: string, index: number) => `${index + 1}. ${question}`).join('\n')}

Una pregunta cuenta como repetida aunque cambies el tipo, el formato o la redacción,
si se resuelve con la misma cuenta o evalúa el mismo caso puntual. Usá números o
situaciones diferentes.${rejectionBlock}${evitarBlock}`
  }

  /** Signatures seen in THIS run — see numericSignature for why it is not global. */
  const runSignatures = new Set<string>()
  // L13.3 · Las previas llegan sólo con el texto: la firma se compara sin tema, de los dos lados.
  const firmasPrevias = new Set(opciones?.firmasDeLasPrevias ? previousQuestionTexts.map((question) => numericSignature({ question })).filter(Boolean) : [])
  // L13.3 · El observador de las rutas cuenta todos los motivos (la tasa de `/admin/salud`): lo nuevo, sólo para quien pasa la opción.
  const contarLoTirado = opciones?.descartarAntesDeVerificar !== undefined
  /** AU6b: las plantillas (enunciado sin números) de esta generación. */
  const runPlantillas: PlantillaDePregunta[] = []
  const TOPE_DE_PLANTILLAS_DESCARTADAS = 2
  let plantillasDescartadas = 0

  /** Returns true when the question is a duplicate, or a numeric one that asks for words, and should be dropped. */
  const shouldDrop = (
    question: { question: string; topic?: string; topicName?: string; type?: string; acceptedAnswers?: unknown; options?: unknown; explanation?: string },
    tiposDeLaTanda: QuestionType[] = finalQuestionTypes,
  ): boolean => {
    const descartar = (motivo: MotivoDeDescarte) => {
      observar?.descarte?.(question as Record<string, unknown>, motivo)
      return true
    }
    // U4: la calculada sin tolerancia (el modelo la omite seguido) va con el 1 % de siempre.
    const conTolerancia = question as { type?: string; tolerance?: unknown }
    if (conTolerancia.type === 'calculated' && !(Number(conTolerancia.tolerance) > 0)) conTolerancia.tolerance = 0.01
    // Decisión 2 de la tanda P: un tipo que no se pidió se descarta y el bucle
    // pide otra pregunta (completa la cantidad).
    if (!tiposDeLaTanda.includes(question.type as QuestionType)) {
      console.log(`[generate-quiz] Dropped (tipo no pedido: ${question.type}):`, largoParaLog(question.question))
      return descartar('tipo-no-pedido')
    }
    // Ronda T · F2 a F7: un tipo como en Moodle mal armado (varias correctas con una sola) se descarta.
    const deTipo = problemaDeTipoMoodle(question as Record<string, unknown>)
    if (deTipo) {
      console.log(`[generate-quiz] Dropped (${deTipo}):`, largoParaLog(question.question))
      return descartar(`forma:${deTipo}`)
    }
    // U3: que sirva, no sólo que se pueda mostrar (pares que no se confunden,
    // un orden único, distractores que no son la misma palabra, una calculada
    // con números razonables). Se descarta y el bucle pide otra, como M2.
    const deCalidad = problemaDeCalidad(question as Record<string, unknown>)
    if (deCalidad) {
      console.log(`[generate-quiz] Dropped (${MOTIVO_DE_CALIDAD[deCalidad]}):`, largoParaLog(question.question))
      return descartar(`calidad:${deCalidad}`)
    }
    // Ronda T · A5: en una unidad conceptual, ni LaTeX, ni numérica, ni cuentas.
    // Salvo una numérica que una persona tildó a mano (A1 la permite): ahí
    // descartarla dejaría sin cuestionario a quien la pidió.
    const deArea =
      question.type === 'numeric' && numericaAMano ? null : problemaDeArea(question, caracterDeLaPregunta(areaCtx, question.topicName))
    if (deArea) {
      console.log(`[generate-quiz] Dropped (${MOTIVO_DE_AREA[deArea]}):`, largoParaLog(question.question))
      return descartar(`area:${deArea}`)
    }
    // M2: el tipo tiene que encajar con la consigna. Lo que se arregla sin IA
    // (un sí/no en orden sujeto-verbo, "el valor" de una inecuación) se
    // reescribe acá mismo; lo demás se descarta y el bucle pide otra pregunta
    // en la tanda siguiente (hasta tres tandas). Cada corrección deja su línea
    // en el log para medir cuántas caen.
    const correccion = corregirTipoDePregunta(question)
    if (correccion.accion === 'regenerar') {
      console.log(`[generate-quiz] Dropped (tipo incoherente: ${MOTIVO_DE_PROBLEMA[correccion.problema]}):`, largoParaLog(question.question))
      return descartar('tipo-incoherente')
    }
    if (correccion.accion === 'reescrita') {
      if (correccion.problema === 'inecuacion-formas') {
        console.log('[generate-quiz] Added the equivalent forms of a solution set:', largoParaLog(question.question))
      } else {
        console.log(`[generate-quiz] Rewrote (tipo incoherente: ${MOTIVO_DE_PROBLEMA[correccion.problema]}):`, largoParaLog(question.question))
      }
      question.question = correccion.cambios.question
      if (correccion.cambios.acceptedAnswers) question.acceptedAnswers = correccion.cambios.acceptedAnswers
    }
    if (isConceptualNumericQuestion(question)) {
      console.log('[generate-quiz] Dropped a numeric question that asks for words:', largoParaLog(question.question))
      return descartar('numerica-conceptual')
    }
    // BW0: la consigna no puede depender de algo que la pantalla no muestra (subrayado, imagen, texto ausente).
    const deFormato = problemaDeFormato(question.question)
    if (deFormato) {
      console.log(`[generate-quiz] Dropped (${MOTIVO_DE_FORMATO[deFormato]}):`, largoParaLog(question.question))
      return descartar('consigna-sin-formato')
    }
    // K3: un solo casillero y una consigna que pide dos resultados. Se descarta
    // y el bucle pide otra, igual que la de arriba.
    if (pideMasDeUnValor(question)) {
      console.log('[generate-quiz] Dropped a question that asks for more than one value:', largoParaLog(question.question))
      return descartar('mas-de-un-valor')
    }

    // AU6b · B3: dos opciones con el mismo valor = dos correctas. Se descarta y se repone.
    if (question.type === 'multiple_choice' && opcionesEquivalentes(question.options, question.question)) {
      console.log('[generate-quiz] Dropped a question with equivalent options:', largoParaLog(question.question))
      return descartar('opciones_equivalentes')
    }

    // U4: con el texto de los huecos, los pares o los pasos (la consigna de esos tipos es genérica).
    const contenido = contenidoParaComparar(question)
    const fingerprint = normalizeQuestionText(contenido)
    if (!fingerprint || previousQuestionFingerprints.has(fingerprint)) return descartar('repetida')

    const signature = numericSignature(question)
    if (signature && runSignatures.has(signature)) {
      console.log('[generate-quiz] Dropped a re-dressed duplicate:', largoParaLog(question.question))
      return descartar('repetida')
    }
    const sinTema = firmasPrevias.size > 0 ? numericSignature({ question: question.question }) : null
    if (sinTema && firmasPrevias.has(sinTema)) {
      console.log('[generate-quiz] Dropped a question too similar to a previous one:', largoParaLog(question.question))
      askedTexts.push(contenido)
      return descartar('parecida-a-previa')
    }

    // AU6b: la misma plantilla con otros números ya vista en esta generación.
    // Muy conservadora (ver plantillaDePregunta): sólo multiple_choice y numeric. Tope: tras
    // 2 descartes por esta regla en la generación, las siguientes sólo se registran.
    const plantilla = plantillaDePregunta(question as Parameters<typeof plantillaDePregunta>[0])
    if (plantilla && runPlantillas.some((otra) => plantillasParecidas(otra, plantilla))) {
      if (plantillasDescartadas < TOPE_DE_PLANTILLAS_DESCARTADAS) {
        plantillasDescartadas++
        console.log('[generate-quiz] Dropped a repeated template:', largoParaLog(question.question))
        return descartar('plantilla_repetida')
      }
      console.log('[generate-quiz] Repeated template NOT dropped (tope de descartes por plantilla):', largoParaLog(question.question))
    }

    const noApta = opciones?.descartarAntesDeVerificar?.(question as Record<string, unknown>)
    if (noApta) {
      console.log(`[generate-quiz] Dropped before verifying (${noApta}):`, largoParaLog(question.question))
      // Que el pedido siguiente no la traiga de vuelta.
      askedTexts.push(contenido)
      return descartar(`no-apta:${noApta}`)
    }

    previousQuestionFingerprints.add(fingerprint)
    if (signature) runSignatures.add(signature)
    if (plantilla) runPlantillas.push(plantilla)
    askedTexts.push(contenido)
    return false
  }

  const pedagogyNote = typeof pedagogyContext === 'string' && pedagogyContext.trim().length > 0
    ? `\nPREFERENCIAS PEDAGOGICAS DEL DOCENTE:\n${pedagogyContext}`
    : ''

  const collectedQuestions = []

  /** U4: la tanda del modelo, tal cual, para quien observa; después se filtra como siempre. */
  // LS409b: el plazo global de esta generación (sólo si la ruta lo pasa).
  const hastaDelPedido = opciones?.plazoMs !== undefined ? Date.now() + opciones.plazoMs : undefined
  const pedirTanda = async (p: Parameters<typeof generateQuizBatch>[0], alRespaldoDelLote?: AlRespaldo) => {
    const respaldo = alRespaldoDelLote ?? opciones?.alRespaldo
    // AS0: un plazo propio del pedido (la rehecha) se combina con el corte del cliente.
    const propio = (p as { abortSignal?: AbortSignal }).abortSignal
    const corte = propio && opciones?.signal ? AbortSignal.any([propio, opciones.signal]) : (propio ?? opciones?.signal)
    const extra = { ...(opciones?.modelo ? { modelo: opciones.modelo } : {}), ...(respaldo ? { alRespaldo: respaldo } : {}), ...(corte ? { abortSignal: corte } : {}), ...(hastaDelPedido !== undefined ? { hasta: hastaDelPedido } : {}) }
    const tanda = await generateQuizBatch(Object.keys(extra).length ? { ...p, ...extra } : p)
    observar?.tanda?.(tanda as Record<string, unknown>[])
    return tanda
  }

  /**
   * Ronda T · A1/A4: con más de un tipo, ninguno pasa de la mitad. Lo que
   * excede el tope queda de reserva: si al final no se completa la cantidad,
   * se usa antes que devolver un 409 (el tope es una regla de calidad, no un
   * motivo para dejar al alumno sin cuestionario).
   */
  const juntarConTope = (total: number, tipos: QuestionType[]) => {
    const juntadas: GeneratedQuestion[] = []
    const reserva: GeneratedQuestion[] = []
    const cuenta = new Map<QuestionType, number>()
    const maximo = maximoPorTipo(total, tipos.length)
    return {
      juntadas,
      agregar(question: GeneratedQuestion) {
        if (tipos.length > 1 && excedeElTope(cuenta, question.type, maximo)) {
          reserva.push(question)
          return
        }
        cuenta.set(question.type, (cuenta.get(question.type) ?? 0) + 1)
        juntadas.push(question)
      },
      completarConReserva() {
        while (juntadas.length < total && reserva.length > 0) juntadas.push(reserva.shift() as GeneratedQuestion)
      },
      /**
       * Falta juntar. Por el tope se pide a lo sumo UNA tanda más que la
       * primera: desde la tercera, si con la reserva alcanza, no se vuelve a
       * llamar al modelo.
       */
      falta(intento: number) {
        if (juntadas.length >= total) return false
        return !(intento >= 2 && juntadas.length + reserva.length >= total)
      },
    }
  }

  /**
   * U1 · Al menos una de cada tipo pedido. Si al juntar falta alguno, se pide
   * una tanda chica sólo de los que faltan (una sola) y cada pregunta nueva
   * reemplaza a una de un tipo que sobra. Lo que no se pudo, va en los avisos.
   */
  const pedidosAMano = tiposPorDefecto ? [] : (tiposAGarantizar ?? explicitQuestionTypes)
  const garantizarTipos = async (preguntas: GeneratedQuestion[], tiposDeLaTanda: QuestionType[]) => {
    const plan = planDeTipos(pedidosAMano.filter((t) => tiposDeLaTanda.includes(t)), tiposDeLaTanda, preguntas.length)
    // La calculada pedida en una unidad conceptual no se fuerza (A1): se avisa.
    const avisos: AvisoDeTipo[] = [
      ...(!tiposPorDefecto && explicitQuestionTypes.includes('calculated') && !finalQuestionTypes.includes('calculated')
        ? [{ tipo: 'calculated' as QuestionType, motivo: 'sin-calculos' as const }]
        : []),
      ...plan.avisos,
    ]
    let actuales = preguntas
    if (plan.garantizar.length > 1) {
      // Una sola tanda extra: es chica (sólo los que faltan) y casi siempre alcanza.
      for (let intento = 0; intento < 1 && tiposFaltantes(plan.garantizar, actuales).length > 0; intento++) {
        const faltan = tiposFaltantes(plan.garantizar, actuales)
        console.log('[generate-quiz] Faltan tipos pedidos, se pide una tanda sólo de esos:', faltan.join(', '))
        const tanda = await pedirTanda({
          subject,
          curriculum,
          modeDescription: descripcionDelModo(areaCtx, faltan.some((t) => TIPOS_CON_CALCULO.includes(t)) ? 'practico' : modoDeLaTanda),
          topicsText,
          questionCount: faltan.length,
          cuotaOrientacion: 0, // BD14b: una reposición de tipos no suma preguntas con la orientación
          previousNote: buildPreviousNote(),
          pedagogyNote,
          specialistRole,
          difficulty,
          nivel,
          grado,
          contextoProfesional,
          perfilAlumnos,
          contenido,
          questionTypes: faltan,
          area: areaCtx.area,
          seccionArea,
          notacion,
          sinCalculo,
          onUsage,
        })
        const nuevas = tanda.filter((q) => faltan.includes(q.type) && !shouldDrop(q, faltan))
        actuales = completarTipos(actuales, nuevas, plan.garantizar).preguntas
      }
      for (const tipo of tiposFaltantes(plan.garantizar, actuales)) avisos.push({ tipo, motivo: 'no-salio' })
    }
    return { preguntas: actuales, avisos: unirAvisos(avisos) }
  }
  const conAvisos = (avisos: AvisoDeTipo[]) => (avisos.length > 0 ? { avisosDeTipos: avisos } : {})

  /**
   * AM1 · Generar en paralelo y a la vista.
   *
   * Los mismos filtros y reglas que el camino de siempre (`shouldDrop`, el tope
   * por tipo, la dedup, los tipos garantizados), pero repartidos en lotes de 3
   * a 4 que corren a la vez. Cada pregunta se entrega apenas pasa la validación
   * por pregunta (Zod + `shouldDrop`) y con el lugar que le toca en el
   * cuestionario: como los lotes terminan en cualquier orden, el `indice` sale
   * del lugar y no de la llegada. En el mixto, las teóricas ocupan los lugares
   * pares y las prácticas los impares (el mismo entrelazado de siempre).
   *
   * Los tipos garantizados no se pueden reemplazar después de emitidos, así que
   * se cuidan antes: cada lote recibe una parte de ellos como pedido y, mientras
   * falte alguno, se reservan lugares para él (la pregunta de otro tipo que
   * llegaría a ocupar ese lugar queda de reserva). Lo que falte se pide en una
   * tanda chica; si no sale, va en los avisos.
   */
  const generarEnParalelo = async (enVivo: GeneracionEnParalelo): Promise<GenerateQuizResult> => {
    const esMixto = mode === 'mixto'
    const tiposGlobales = esMixto ? finalQuestionTypes : batchQuestionTypes

    interface Parte {
      nombre: string
      total: number
      tipos: QuestionType[]
      mix: QuestionTypeMix | undefined
      modeDescription: string
      seccion: string
      /** El lugar en el cuestionario de la k-ésima pregunta de esta parte. */
      lugar: (k: number) => number
      emitidas: GeneratedQuestion[]
      reserva: GeneratedQuestion[]
      cuenta: Map<QuestionType, number>
      maximo: number
      /** Lugares (0…total-1) ya ocupados y lugares apartados para un lote en marcha. */
      usados: Set<number>
      apartados: Set<number>
    }
    const nuevaParte = (p: Pick<Parte, 'nombre' | 'total' | 'tipos' | 'mix' | 'modeDescription' | 'seccion' | 'lugar'>): Parte => ({
      ...p,
      emitidas: [],
      reserva: [],
      cuenta: new Map(),
      maximo: maximoPorTipo(p.total, p.tipos.length),
      usados: new Set(),
      apartados: new Set(),
    })
    const teoricoCount = Math.ceil(questionCount / 2)
    const practicoCount = Math.floor(questionCount / 2)
    const partes: Parte[] = esMixto
      ? [
          nuevaParte({ nombre: 'teorico', total: teoricoCount, tipos: teoricoQuestionTypes, mix: teoricoQuestionMix, modeDescription: descripcionDelModo(areaCtx, 'teorico'), seccion: seccionDeArea(areaCtx, 'teorico'), lugar: (k) => 2 * k }),
          nuevaParte({ nombre: 'practico', total: practicoCount, tipos: finalQuestionTypes, mix: questionMix, modeDescription: descripcionDelModo(areaCtx, 'practico'), seccion: seccionDeArea(areaCtx, 'practico'), lugar: (k) => 2 * k + 1 }),
        ].filter((p) => p.total > 0)
      : [nuevaParte({ nombre: modoDeLaTanda, total: questionCount, tipos: batchQuestionTypes, mix: batchQuestionMix, modeDescription, seccion: seccionArea, lugar: (k) => k })]

    // U1 · lo que hay que garantizar (igual que `garantizarTipos`).
    const plan = planDeTipos(pedidosAMano.filter((t) => tiposGlobales.includes(t)), tiposGlobales, questionCount)
    const garantizar = plan.garantizar.length > 1 ? plan.garantizar : []
    const avisosBase: AvisoDeTipo[] = [
      ...(!tiposPorDefecto && explicitQuestionTypes.includes('calculated') && !finalQuestionTypes.includes('calculated')
        ? [{ tipo: 'calculated' as QuestionType, motivo: 'sin-calculos' as const }]
        : []),
      ...plan.avisos,
    ]
    const repartoMitades = esMixto ? repartirEntreMitades(garantizar, teoricoCount, practicoCount) : null
    const garantizadosDe = (parte: Parte): QuestionType[] =>
      !repartoMitades ? garantizar : parte.nombre === 'teorico' ? repartoMitades.teorico : repartoMitades.practico

    const todas: GeneratedQuestion[] = []
    const salida: { indice: number; pregunta: GeneratedQuestion }[] = []
    let fallos = 0
    let ultimoError: unknown
    let sinValidar = 0

    /** Los lugares de la parte que no están ocupados ni apartados, de menor a mayor. */
    const lugaresLibres = (parte: Parte) =>
      Array.from({ length: parte.total }, (_, k) => k).filter((k) => !parte.usados.has(k) && !parte.apartados.has(k))

    // AS0: las preguntas que salen sin que el verificador alcanzara a mirarlas.
    const sinVerificar = new WeakSet<object>()
    /** BE1: las que el verificador no miró y el alumno no ve (salvo que no quede otra). */
    const retenidas: { parte: Parte; q: GeneratedQuestion; vencida: boolean }[] = []
    const verif = opciones?.verificador
    let modeloVerificador: LanguageModel | undefined = verif?.modelo
    const hayVerificador = (() => {
      if (!verif) return false
      if (verif.llamar || verif.modelo) return true
      if (verificadorApagado()) return false
      try {
        modeloVerificador = modeloPara('verificar_pregunta').modelo
        return true
      } catch {
        return false
      }
    })()
    const verificarUna = (q: GeneratedQuestion, rehecha: boolean) =>
      verificarPregunta(q, {
        modelo: modeloVerificador,
        esfuerzo: verif?.esfuerzo,
        timeoutMs: verif?.timeoutMs,
        materia: subject,
        llamar: verif?.llamar,
        paraElBanco: verif?.paraElBanco,
        alUso: verif?.alUso,
        signal: opciones?.signal,
      }).then((r) => {
        verif?.alVeredicto?.({ pregunta: q as Record<string, unknown>, estado: r.estado, rehecha, causa: r.causa ?? null, ...(r.aceptadas ? { aceptadas: r.aceptadas } : {}) })
        return r
      })

    const emitir = (parte: Parte, q: GeneratedQuestion, lote?: Lote): Promise<void> => {
      // El lugar se toma ya, antes de cualquier espera: dos lotes no se pisan.
      // Es el de su lote (así la pantalla sabe qué esqueleto llenar), o el primero libre.
      const propio = lote?.lugares.find((k) => !parte.usados.has(k))
      const k = propio ?? lugaresLibres(parte)[0]
      if (k === undefined) {
        // Sin lugar para ella: nunca sale con un índice roto; queda de reserva.
        parte.reserva.push(q)
        return Promise.resolve()
      }
      if (lote && propio !== undefined) lote.lugares.splice(lote.lugares.indexOf(propio), 1)
      parte.usados.add(k)
      const indice = parte.lugar(k)
      parte.emitidas.push(q)
      todas.push(q)
      parte.cuenta.set(q.type, (parte.cuenta.get(q.type) ?? 0) + 1)
      const pregunta = shuffleAndRenumber(anclarTema(q, topics ?? []), `q${indice + 1}`)
      salida.push({ indice, pregunta })
      return Promise.resolve(enVivo.alPregunta({ id: idDePregunta(), indice, pregunta, ...(sinVerificar.has(q) ? { sinVerificar: true } : {}) })).catch(() => {})
    }

    // L13.3: lo que se generó (y quizá se verificó) y no se entrega.
    const tirada = (q: GeneratedQuestion, motivo: MotivoDeDescarte) => {
      if (contarLoTirado) observar?.descarte?.(q as Record<string, unknown>, motivo)
      return null
    }

    /** Entra al cuestionario, o queda de reserva (tope por tipo, o lugar guardado para un tipo que falta). */
    const aceptar = (parte: Parte, q: GeneratedQuestion, lote: Lote): Promise<void> | null => {
      if (parte.emitidas.length >= parte.total) return tirada(q, 'sobrante')
      if (!lote.lugares.some((k) => !parte.usados.has(k)) && lugaresLibres(parte).length === 0) return tirada(q, 'sobrante')
      const faltan = tiposFaltantes(garantizar, todas)
      if (!faltan.includes(q.type)) {
        if (parte.tipos.length > 1 && excedeElTope(parte.cuenta, q.type, parte.maximo)) {
          parte.reserva.push(q)
          return null
        }
        if (questionCount - todas.length - 1 < faltan.length) {
          parte.reserva.push(q)
          return null
        }
      }
      return emitir(parte, q, lote)
    }

    interface Lote {
      parte: Parte
      cantidad: number
      tipos: QuestionType[]
      temas: { id: string; name: string }[]
      enfoque?: string
      garantizados: QuestionType[]
      /** Los lugares de la parte que le tocan a este lote (los esqueletos que llena). */
      lugares: number[]
      numero: number
      de: number
      /** BD14b: cuántas preguntas de este lote pueden usar la orientación (el tope es del cuestionario entero). */
      cuota?: number
      reintento?: boolean
    }

    const cortado = () => opciones?.signal?.aborted === true
    // BE1: tope de latencia del alumno: vencido, no se piden más reposiciones ni rehechas.
    const limiteDelAlumno = verif?.soloVerificadas ? Date.now() + (verif.plazoGlobalMs ?? PLAZO_GLOBAL_ALUMNO_MS) : Infinity
    const sinTiempo = () => Date.now() > limiteDelAlumno

    /** Los lugares que no se usaron vuelven a quedar libres, haya salido bien o mal el lote. */
    const correrLote = async (lote: Lote): Promise<void> => {
      try {
        await correrLoteInterno(lote)
      } finally {
        if (!lote.reintento) for (const k of lote.lugares) lote.parte.apartados.delete(k)
      }
    }

    /**
     * AS0 · Una pregunta rehecha: una sola pregunta nueva del mismo tipo y tema, con la misma tanda
     * que el lote y avisándole al modelo que la anterior tenía la clave mal. Pasa por Zod y por los
     * mismos filtros. `null` si no salió nada que sirva.
     */
    const rehacer = async (lote: Lote, mala: GeneratedQuestion, baseTanda: Parameters<typeof pedirTanda>[0]): Promise<GeneratedQuestion | null> => {
      if (cortado() || sinTiempo()) return null
      const delTema = lote.temas.filter((t) => t.id === mala.topic || normalizeQuestionText(t.name) === normalizeQuestionText(String(mala.topicName ?? '')))
      // La rehecha tiene plazo propio: el cierre del stream la espera. Vencida, se descarta (`clave_dudosa`).
      const plazo = new AbortController()
      let reloj: ReturnType<typeof setTimeout> | undefined
      const vencida = new Promise<'vencida'>((resolve) => {
        reloj = setTimeout(() => {
          plazo.abort()
          resolve('vencida')
        }, verif?.plazoDeRehechaMs ?? PLAZO_DE_REHECHA_MS)
      })
      try {
        const pedido = pedirTanda(
          {
            ...baseTanda,
            abortSignal: plazo.signal,
            questionCount: 1,
            cuotaOrientacion: 0, // BD14b: sin saber si la rehecha reemplaza a una con orientación, la conservadora: ninguna
            questionTypes: [mala.type],
            questionMix: undefined,
            topicsText: (delTema.length > 0 ? delTema : lote.temas).map((t) => `- ${t.name}`).join('\n'),
            previousNote:
              buildPreviousNote() +
              '\nUna pregunta anterior de este tema salió con la respuesta correcta mal marcada. Hacé una distinta: resolvela vos antes de escribirla, chequeá cada cuenta y que la explicación llegue exactamente a la opción marcada.',
          },
          respaldoPorLote(opciones?.alRespaldo),
        )
        pedido.catch(() => {})
        const tanda = await Promise.race([pedido, vencida])
        if (tanda === 'vencida') {
          console.warn('[generate-quiz] La pregunta rehecha no respondió a tiempo: se descarta.')
          return null
        }
        const crudo = tanda[0]
        if (!crudo || !quizSchema.safeParse({ questions: [crudo] }).success) return null
        const q = { ...crudo, id: crudo.id || mala.id, topic: crudo.topic || mala.topic || 'unknown', topicName: crudo.topicName || mala.topicName || 'Unknown Topic' }
        return shouldDrop(q, [mala.type]) ? null : q
      } catch (error) {
        console.warn('[generate-quiz] No se pudo rehacer una pregunta con la clave dudosa:', errorParaLog(error))
        return null
      } finally {
        if (reloj) clearTimeout(reloj)
      }
    }

    /**
     * AS0 · Verifica la pregunta antes de emitirla. `mal`: se rehace una vez y se verifica de nuevo; si
     * vuelve a dar mal se descarta (`clave_dudosa`) y la reposición pide otra. Sin respuesta del
     * verificador: sale igual, marcada. Nunca lanza.
     */
    const verificarYAceptar = async (parte: Parte, q: GeneratedQuestion, lote: Lote, baseTanda: Parameters<typeof pedirTanda>[0]): Promise<void> => {
      if (cortado()) return
      if (parte.emitidas.length >= parte.total) return void tirada(q, 'sobrante')
      let actual = q
      let veredicto = await verificarUna(actual, false)
      if (veredicto.estado === 'mal') {
        const nueva = await rehacer(lote, actual, baseTanda)
        if (!nueva) {
          observar?.descarte?.(actual as Record<string, unknown>, 'clave_dudosa')
          return
        }
        tirada(actual, 'clave_dudosa') // L13.3: la original también se pagó
        actual = nueva
        veredicto = await verificarUna(actual, true)
        if (veredicto.estado === 'mal') {
          observar?.descarte?.(actual as Record<string, unknown>, 'clave_dudosa')
          return
        }
      }
      if (veredicto.estado === 'sin_verificar') {
        if (verif?.soloVerificadas) {
          retenidas.push({ parte, q: actual, vencida: veredicto.causa === 'vencido' })
          return
        }
        sinVerificar.add(actual)
      }
      const emision = aceptar(parte, actual, lote)
      if (emision) await emision
    }

    const correrLoteInterno = async (lote: Lote): Promise<void> => {
      const { parte } = lote
      if (cortado()) return
      const pista = [
        lote.enfoque
          ? `\nENFOQUE DE ESTE LOTE: dedicá las preguntas sobre todo al tema "${lote.enfoque}"; otros lotes del mismo cuestionario se ocupan de los demás.`
          : '',
        lote.de > 1 ? '\nEste lote es una parte de un cuestionario más grande: elegí situaciones y números poco obvios, para no repetir lo que otros lotes podrían preguntar.' : '',
        lote.garantizados.length > 0 ? `\nINCLUÍ al menos una pregunta de cada uno de estos tipos: ${lote.garantizados.join(', ')}.` : '',
      ].join('')
      const baseTanda: Parameters<typeof pedirTanda>[0] = {
        subject,
        curriculum,
        modeDescription: parte.modeDescription,
        topicsText: lote.temas.map((t) => `- ${t.name}`).join('\n'),
        questionCount: lote.cantidad,
        cuotaOrientacion: lote.cuota ?? 0,
        previousNote: buildPreviousNote() + pista,
        pedagogyNote,
        specialistRole,
        difficulty,
        nivel,
        grado,
        contextoProfesional,
        perfilAlumnos,
        contenido,
        questionTypes: lote.tipos,
        questionMix: lote.tipos === parte.tipos ? parte.mix : undefined,
        area: areaCtx.area,
        seccionArea: parte.seccion,
        notacion,
        sinCalculo,
        onUsage,
      }
      let tanda: GeneratedQuestion[]
      try {
        tanda = await pedirTanda(
          baseTanda,
          // El respaldo de ESTE lote: cada uno abre y cierra su propia fila de uso.
          respaldoPorLote(opciones?.alRespaldo),
        )
      } catch (error) {
        fallos++
        ultimoError = error
        console.warn(`[generate-quiz] El lote ${lote.numero}/${lote.de} falló:`, errorParaLog(error))
        return
      }
      const emisiones: Promise<void>[] = []
      let invalidas = 0
      for (const crudo of tanda) {
        // Zod por pregunta, no por lote: una mal armada no tira a las demás.
        if (!quizSchema.safeParse({ questions: [crudo] }).success) {
          invalidas++
          observar?.descarte?.(crudo as Record<string, unknown>, 'forma:zod')
          continue
        }
        const q = { ...crudo, id: crudo.id || `q${todas.length + 1}`, topic: crudo.topic || 'unknown', topicName: crudo.topicName || 'Unknown Topic' }
        if (shouldDrop(q, lote.tipos)) continue
        if (hayVerificador && esVerificable(q, { paraElBanco: verif?.paraElBanco })) {
          // AS0: cada pregunta se verifica por su cuenta, a la vez que las demás.
          emisiones.push(verificarYAceptar(parte, q, lote, baseTanda))
          continue
        }
        const emision = aceptar(parte, q, lote)
        if (emision) emisiones.push(emision)
      }
      await Promise.all(emisiones)
      if (invalidas > 0) {
        // Se reintenta sólo lo que no validó, una vez, sobre los mismos lugares que le quedaban.
        if (lote.reintento) sinValidar += invalidas
        else if (!cortado()) await correrLote({ ...lote, cantidad: invalidas, cuota: 0, garantizados: [], reintento: true })
      }
    }

    /** Parte la necesidad de cada parte en lotes de 3–4 y reparte los temas entre ellos. */
    const armarLotes = (necesidad: (p: Parte) => number, temasEnOrden: { id: string; name: string }[], totalConCuota = 0): Lote[] => {
      const planes = partes.flatMap((parte) => repartirEnLotes(Math.max(0, necesidad(parte))).map((cantidad) => ({ parte, cantidad })))
      const reparto = repartirTemas(temasEnOrden, planes.length)
      const cuotas = repartirCuotaDeOrientacion(totalConCuota, planes.map((pl) => pl.cantidad))
      const lotes: Lote[] = planes.map((pl, i) => ({
        ...pl,
        tipos: pl.parte.tipos,
        temas: reparto[i].temas.length > 0 ? reparto[i].temas : (topics ?? []),
        enfoque: reparto[i].enfoque?.name,
        garantizados: [],
        lugares: [],
        numero: i + 1,
        de: planes.length,
        cuota: cuotas[i],
      }))
      for (const parte of partes) {
        const libres = lugaresLibres(parte)
        for (const lote of lotes.filter((l) => l.parte === parte)) {
          lote.lugares = libres.splice(0, lote.cantidad)
          for (const k of lote.lugares) parte.apartados.add(k)
        }
      }
      for (const parte of partes) {
        const suyos = lotes.filter((l) => l.parte === parte)
        garantizadosDe(parte).forEach((tipo, i) => {
          const lote = suyos[i % Math.max(1, suyos.length)]
          if (lote && lote.garantizados.length < lote.cantidad) lote.garantizados.push(tipo)
        })
      }
      return lotes
    }

    const primeros = armarLotes((p) => p.total, topics ?? [], questionCount)
    await Promise.all(primeros.map(correrLote))
    if (todas.length === 0 && fallos === primeros.length && fallos > 0) throw ultimoError

    // Lo que faltó (descartadas, lotes caídos, un tipo que no salió): hasta dos tandas más.
    for (let ronda = 0; ronda < 2 && todas.length < questionCount && !cortado() && !sinTiempo(); ronda++) {
      const antes = todas.length
      const tiposPorParte = new Map<Parte, QuestionType[]>()
      for (const tipo of tiposFaltantes(garantizar, todas)) {
        const parte = partes.find((p) => p.tipos.includes(tipo) && p.emitidas.length < p.total)
        if (parte) tiposPorParte.set(parte, [...(tiposPorParte.get(parte) ?? []), tipo])
      }
      const lotesDeTipos: Lote[] = [...tiposPorParte].map(([parte, tipos], i) => ({
        parte,
        cantidad: tipos.length,
        tipos,
        temas: topics ?? [],
        garantizados: [],
        lugares: [],
        numero: i + 1,
        de: 1,
      }))
      for (const lote of lotesDeTipos) {
        lote.lugares = lugaresLibres(lote.parte).slice(0, lote.cantidad)
        for (const k of lote.lugares) lote.parte.apartados.add(k)
      }
      const cobertura = (t: { name: string }) => todas.filter((q) => normalizeQuestionText(String(q.topicName ?? '')) === normalizeQuestionText(t.name)).length
      const menosCubiertosPrimero = [...(topics ?? [])].sort((a, b) => cobertura(a) - cobertura(b))
      const lotesDeCantidad = armarLotes((p) => p.total - p.emitidas.length - (tiposPorParte.get(p)?.length ?? 0), menosCubiertosPrimero)
      const lotes = [...lotesDeTipos, ...lotesDeCantidad]
      if (lotes.length === 0) break
      await Promise.all(lotes.map(correrLote))
      if (todas.length === antes) break
    }

    // El tope por tipo es una regla de calidad, no un motivo para dejar sin cuestionario: la reserva completa.
    for (const parte of partes) {
      while (parte.emitidas.length < parte.total && parte.reserva.length > 0 && lugaresLibres(parte).length > 0) {
        const faltan = tiposFaltantes(garantizar, todas)
        const i = parte.reserva.findIndex((q) => faltan.includes(q.type))
        await emitir(parte, parte.reserva.splice(i >= 0 ? i : 0, 1)[0])
      }
    }

    // BE1: nada verificado salió. Antes que una práctica vacía, se entregan las retenidas (sin marca para el alumno).
    if (todas.length === 0) {
      for (const { parte, q } of retenidas) {
        if (parte.emitidas.length >= parte.total || lugaresLibres(parte).length === 0) continue
        await emitir(parte, q)
      }
    }

    // L13.3: lo que quedó de reserva sobró; lo retenido que no se entregó se cuenta según por qué no tuvo veredicto.
    for (const parte of partes) for (const q of parte.reserva) tirada(q, 'sobrante')
    for (const { q, vencida } of retenidas) if (!todas.includes(q)) tirada(q, vencida ? 'vencida' : 'sin-veredicto')

    if (todas.length === 0) {
      return {
        ok: false,
        reason: 'insufficient_variety',
        message: esMixto
          ? 'No se pudo generar un cuestionario mixto con suficiente variedad. Intentá otra vez.'
          : 'No se pudo generar un nuevo cuestionario completamente distinto. Intentá otra vez.',
      }
    }

    const faltan = Math.max(0, questionCount - todas.length)
    if (faltan > 0 && fallos > 0) enVivo.alAviso?.(AVISOS_EN_VIVO.loteCaido)
    if (faltan > 0 && sinValidar > 0) enVivo.alAviso?.(AVISOS_EN_VIVO.noValidaron(sinValidar))
    const avisos = unirAvisos([...avisosBase, ...tiposFaltantes(garantizar, todas).map((tipo) => ({ tipo, motivo: 'no-salio' as const }))])
    return {
      ok: true,
      questions: salida.sort((a, b) => a.indice - b.indice).map((s) => s.pregunta),
      faltan,
      ...conAvisos(avisos),
    }
  }

  if (opciones?.enVivo) return generarEnParalelo(opciones.enVivo)

  if (mode === 'mixto') {
    const teoricoCount = Math.ceil(questionCount / 2)
    const practicoCount = Math.floor(questionCount / 2)
    const teorico = juntarConTope(teoricoCount, teoricoQuestionTypes)
    const practico = juntarConTope(practicoCount, finalQuestionTypes)
    // BD14b: el tope es del cuestionario entero; cada mitad lleva su parte de la cuota.
    const cuotasMixto = repartirCuotaDeOrientacion(questionCount, [teoricoCount, practicoCount])
    const teoricoCollected = teorico.juntadas
    const practicoCollected = practico.juntadas

    for (let attempt = 0; attempt < 3 && (teorico.falta(attempt) || practico.falta(attempt)); attempt++) {
      if (teorico.falta(attempt)) {
        const teoricoBatch = await pedirTanda({
          subject,
          curriculum,
          modeDescription: descripcionDelModo(areaCtx, 'teorico'),
          topicsText,
          questionCount: teoricoCount,
          cuotaOrientacion: cuotasMixto[0],
          previousNote: buildPreviousNote(),
          pedagogyNote,
          specialistRole,
          difficulty,
          nivel,
          grado,
          contextoProfesional,
          perfilAlumnos,
          contenido,
          questionTypes: teoricoQuestionTypes,
          questionMix: teoricoQuestionMix,
          area: areaCtx.area,
          seccionArea: seccionDeArea(areaCtx, 'teorico'),
          notacion,
          sinCalculo,
          onUsage,
        })

        for (const question of teoricoBatch) {
          if (shouldDrop(question, teoricoQuestionTypes)) continue
          teorico.agregar(question)
          if (teoricoCollected.length === teoricoCount) break
        }
      }

      if (practico.falta(attempt)) {
        const practicoBatch = await pedirTanda({
          subject,
          curriculum,
          modeDescription: descripcionDelModo(areaCtx, 'practico'),
          topicsText,
          questionCount: practicoCount,
          cuotaOrientacion: cuotasMixto[1],
          // Rebuilt here on purpose: by now it also lists the teórico half,
          // so the práctico batch can no longer restate the same exercise.
          previousNote: buildPreviousNote(),
          pedagogyNote,
          specialistRole,
          difficulty,
          nivel,
          grado,
          contextoProfesional,
          perfilAlumnos,
          contenido,
          questionTypes: finalQuestionTypes,
          questionMix,
          area: areaCtx.area,
          seccionArea: seccionDeArea(areaCtx, 'practico'),
          notacion,
          sinCalculo,
          onUsage,
        })

        for (const question of practicoBatch) {
          if (shouldDrop(question, finalQuestionTypes)) continue
          practico.agregar(question)
          if (practicoCollected.length === practicoCount) break
        }
      }
    }
    teorico.completarConReserva()
    practico.completarConReserva()

    if (teoricoCollected.length < teoricoCount || practicoCollected.length < practicoCount) {
      return {
        ok: false,
        reason: 'insufficient_variety',
        message: 'No se pudo generar un cuestionario mixto con suficiente variedad. Probá otra vez.',
      }
    }

    const mezcladas = interleaveQuestions(teoricoCollected, practicoCollected, questionCount)
    const { preguntas: mixedQuestions, avisos } = await garantizarTipos(mezcladas, finalQuestionTypes)
    return {
      ok: true,
      questions: mixedQuestions.map((q, idx) => shuffleAndRenumber(anclarTema(q, topics ?? []), `q${idx + 1}`)),
      ...conAvisos(avisos),
    }
  }

  const juntando = juntarConTope(questionCount, batchQuestionTypes)
  for (let attempt = 0; attempt < 3 && juntando.falta(attempt); attempt++) {
    const generatedQuestions = await pedirTanda({
      subject,
      curriculum,
      modeDescription,
      topicsText,
      questionCount,
      cuotaOrientacion: maxPreguntasConOrientacion(questionCount),
      // Rebuilt on every attempt so retry #2 knows what attempt #1 produced.
      previousNote: buildPreviousNote(),
      pedagogyNote,
      specialistRole,
      difficulty,
      nivel,
      grado,
      contextoProfesional,
      perfilAlumnos,
      contenido,
      questionTypes: batchQuestionTypes,
      questionMix: batchQuestionMix,
      area: areaCtx.area,
      seccionArea,
      notacion,
      sinCalculo,
      onUsage,
    })


    for (const question of generatedQuestions) {
      if (shouldDrop(question, batchQuestionTypes)) continue

      juntando.agregar(question)

      if (juntando.juntadas.length === questionCount) {
        break
      }
    }
  }
  juntando.completarConReserva()
  collectedQuestions.push(...juntando.juntadas)

  if (collectedQuestions.length < questionCount) {
    return {
      ok: false,
      reason: 'insufficient_variety',
      message: 'No se pudo generar un nuevo cuestionario completamente distinto. Probá otra vez.',
    }
  }

  const { preguntas: conTodosLosTipos, avisos } = await garantizarTipos(collectedQuestions, batchQuestionTypes)

  // O14: el tema de cada pregunta, anclado a los pedidos (ver anclarTema).
  return {
    ok: true,
    questions: conTodosLosTipos.map((q, idx) => shuffleAndRenumber(anclarTema(q, topics ?? []), `q${idx + 1}`)),
    ...conAvisos(avisos),
  }
}
