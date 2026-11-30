/**
 * Ronda U · U3 — Validadores de calidad de los tipos como en Moodle.
 *
 * Misma idea que M2 (`lib/validar-tipo-de-pregunta.ts`): al generar, una
 * pregunta que no pasa se descarta y el bucle pide otra; los scripts de QA
 * (`scripts/qa/tipos-moodle-calidad.ts`) listan las guardadas que no pasan.
 *
 * `problemaDeTipoMoodle` (F2 a F7) mira la forma: que se pueda mostrar y
 * corregir. Esto mira si la pregunta **sirve**: pares que no se confunden, un
 * orden que no admite dos respuestas, distractores que no son la misma
 * palabra, una calculada que da números razonables con cualquier valor.
 *
 * "Sinónimo" acá es aproximado, sin diccionario: la misma palabra con otra
 * tilde, mayúscula, artículo, plural o género, o una diferencia de una letra
 * (`pareceLaMisma`). Los sinónimos de verdad ("auto" / "coche") no se ven.
 *
 * Todo es puro.
 */
import { comodinesDe, evaluarFormula } from '@/lib/evaluar-formula'
import { aleatorioConSemilla } from '@/lib/calculada'
import { partesDelTexto } from '@/lib/tipos-moodle'

export type ProblemaDeCalidad =
  | 'emparejamiento-cantidad'
  | 'emparejamiento-repetido'
  | 'emparejamiento-par-igual'
  | 'ordenamiento-sin-criterio'
  | 'ordenamiento-intercambiable'
  | 'huecos-sin-respuesta'
  | 'huecos-sinonimo'
  | 'palabra-faltante-sinonimo'
  | 'calculada-formula'
  | 'calculada-comodines'
  | 'calculada-valores'
  | 'calculada-correcta'
  | 'varias-correctas-cantidad'
  | 'varias-correctas-repetida'
  | 'respuesta-en-el-enunciado'
  | 'cita-sin-texto'

export const MOTIVO_DE_CALIDAD: Record<ProblemaDeCalidad, string> = {
  'emparejamiento-cantidad': 'emparejamiento sin 3 a 6 pares',
  'emparejamiento-repetido': 'emparejamiento con dos pares o dos respuestas que se confunden',
  'emparejamiento-par-igual': 'emparejamiento con un par que repite la misma palabra',
  'ordenamiento-sin-criterio': 'ordenamiento sin un criterio de orden en la consigna',
  'ordenamiento-intercambiable': 'ordenamiento con dos pasos que se confunden',
  'huecos-sin-respuesta': 'huecos sin su respuesta',
  'huecos-sinonimo': 'huecos con una opción que es la misma palabra que otra',
  'palabra-faltante-sinonimo': 'palabra faltante con una opción incorrecta que es la misma palabra que la correcta',
  'calculada-formula': 'calculada con una fórmula que no se puede evaluar',
  'calculada-comodines': 'calculada con comodines del enunciado y de la fórmula que no coinciden',
  'calculada-valores': 'calculada que no da un número razonable con algún juego de valores',
  'calculada-correcta': 'calculada cuya respuesta no sale de la fórmula',
  'varias-correctas-cantidad': 'varias correctas sin al menos 2 correctas y 1 incorrecta',
  'varias-correctas-repetida': 'varias correctas con dos opciones que son la misma',
  'respuesta-en-el-enunciado': 'respuesta corta cuya respuesta aceptada ya está escrita en el enunciado',
  'cita-sin-texto': 'enunciado que remite a un texto o un gráfico que no está',
}

// ─── Comparar palabras ──────────────────────────────────────────────────────

const ARTICULOS = /^(el|la|los|las|un|una|unos|unas|lo)\s+/

/** Minúsculas, sin tildes, sin signos ni artículo inicial, espacios simples. */
export function normalizarPalabra(texto: unknown): string {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(ARTICULOS, '')
}

/** Sólo letras, espacios y puntuación de texto (nada de números ni símbolos). */
function esTexto(texto: unknown): boolean {
  return /^[\p{L}\s'’.,;:!?¡¿()"«»-]+$/u.test(String(texto ?? '').trim())
}

const sinEspacios = (texto: unknown) => String(texto ?? '').toLowerCase().replace(/\s+/g, '')

/** Saca el plural y el género más comunes: "culturales" → "cultural", "pequeña" → "pequen". */
function raiz(palabra: string): string {
  return palabra
    .split(' ')
    .map((w) => (w.length > 4 ? w.replace(/(es|s)$/, '').replace(/[ao]$/, '') : w))
    .join(' ')
}

function distancia(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 1) return 2
  const fila = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    let previo = fila[0]
    fila[0] = i
    for (let j = 1; j <= b.length; j++) {
      const actual = fila[j]
      fila[j] = Math.min(fila[j] + 1, fila[j - 1] + 1, previo + (a[i - 1] === b[j - 1] ? 0 : 1))
      previo = actual
    }
  }
  return fila[b.length]
}

/**
 * Dos opciones que un alumno no podría distinguir: la misma palabra con otra
 * tilde, artículo, plural o género, o con una letra de diferencia (en
 * palabras de 6 letras o más, para no juntar "casa" y "cosa").
 */
export function pareceLaMisma(a: unknown, b: unknown): boolean {
  // Con números o símbolos (una expresión, una fórmula, una fecha) sólo cuenta
  // si es exactamente lo mismo: "x^2" y "x·2" no son la misma opción.
  if (!esTexto(a) || !esTexto(b)) return sinEspacios(a) === sinEspacios(b) && sinEspacios(a) !== ''
  const x = normalizarPalabra(a)
  const y = normalizarPalabra(b)
  if (!x || !y) return false
  if (x === y || raiz(x) === raiz(y)) return true
  return Math.min(x.length, y.length) >= 6 && distancia(x, y) <= 1
}

/** Las palabras con contenido de un texto (sin las de 3 letras o menos). */
function palabras(texto: unknown): Set<string> {
  return new Set(normalizarPalabra(texto).split(' ').filter((w) => w.length > 3).map((w) => raiz(w)))
}

/**
 * Dos textos casi iguales: la misma frase, o las mismas palabras con contenido
 * en otro orden o con otros artículos. No alcanza con muchas en común: "mayor
 * al precio" y "menor al precio" se distinguen, y es justo lo que se evalúa.
 */
function casiIguales(a: unknown, b: unknown): boolean {
  if (pareceLaMisma(a, b)) return true
  const x = palabras(a)
  const y = palabras(b)
  if (x.size < 2 || x.size !== y.size) return false
  return [...x].every((w) => y.has(w))
}

const algunParCon = <T>(lista: readonly T[], igual: (a: T, b: T) => boolean) =>
  lista.some((a, i) => lista.slice(i + 1).some((b) => igual(a, b)))

// ─── Por tipo ───────────────────────────────────────────────────────────────

function emparejamiento(q: Record<string, unknown>): ProblemaDeCalidad | null {
  const pares = Array.isArray(q.pairs) ? (q.pairs as { left?: unknown; right?: unknown }[]) : []
  if (pares.length < 3 || pares.length > 6) return 'emparejamiento-cantidad'
  if (pares.some((p) => pareceLaMisma(p.left, p.right))) return 'emparejamiento-par-igual'
  if (algunParCon(pares.map((p) => p.left), casiIguales)) return 'emparejamiento-repetido'
  const derechas = [...pares.map((p) => p.right), ...(Array.isArray(q.distractors) ? q.distractors : [])]
  if (algunParCon(derechas, casiIguales)) return 'emparejamiento-repetido'
  return null
}

/**
 * Lo que dice cómo ordenar: un orden con nombre (cronológico, de menor a
 * mayor, de lo más antiguo a lo más reciente, de la primera a la última) o
 * los pasos de un procedimiento. Sin eso, dos órdenes pueden estar bien.
 */
const CRITERIO_DE_ORDEN =
  /\b(cronol[oó]gic\w*|secuencia|pasos?|etapas?|fases?|procedimiento|proceso|primer[oa]?|[uú]ltim[oa]|antes|despu[eé]s|antigu\w*|reciente\w*|menor|mayor|ascendente|descendente|creciente|decreciente|orden\s+en\s+que|orden\s+de|de\s+\w+\s+a\s+\w+|siglo|a[nñ]o|fecha|temprano|tard[ií]o)\b/i

function ordenamiento(q: Record<string, unknown>): ProblemaDeCalidad | null {
  const items = Array.isArray(q.items) ? q.items : []
  if (algunParCon(items, casiIguales)) return 'ordenamiento-intercambiable'
  if (!CRITERIO_DE_ORDEN.test(String(q.question ?? ''))) return 'ordenamiento-sin-criterio'
  return null
}

function huecos(q: Record<string, unknown>): ProblemaDeCalidad | null {
  const texto = typeof q.text === 'string' ? q.text : ''
  const choices = Array.isArray(q.choices) ? q.choices : []
  const numeros = partesDelTexto(texto).flatMap((p) => (p.tipo === 'hueco' ? [p.hueco] : []))
  const k = numeros.length
  // Cada hueco [[n]] tiene su respuesta: la opción n (las primeras k).
  if (k === 0 || numeros.some((n) => n < 1 || n > choices.length || !normalizarPalabra(choices[n - 1]))) return 'huecos-sin-respuesta'
  if (algunParCon(choices, pareceLaMisma)) return 'huecos-sinonimo'
  return null
}

function palabraFaltante(q: Record<string, unknown>): ProblemaDeCalidad | null {
  const opciones = Array.isArray(q.options) ? q.options : []
  const correcta = Number(q.correctAnswer)
  if (!Number.isInteger(correcta) || correcta < 0 || correcta >= opciones.length) return 'huecos-sin-respuesta'
  if (opciones.some((o, i) => i !== correcta && pareceLaMisma(o, opciones[correcta]))) return 'palabra-faltante-sinonimo'
  return null
}

/** Un resultado que se puede poner en un examen: finito y sin exagerar. */
const razonable = (x: number) => Number.isFinite(x) && Math.abs(x) <= 1e9

function calculada(q: Record<string, unknown>): ProblemaDeCalidad | null {
  const formula = typeof q.formula === 'string' ? q.formula : ''
  const variables = Array.isArray(q.variables) ? (q.variables as { name: string; min: number; max: number; decimals: number }[]) : []
  const enunciado = String(q.plantilla ?? q.question ?? '')
  const nombres = variables.map((v) => v?.name)
  const deEnunciado = comodinesDe(enunciado)
  const deFormula = comodinesDe(formula)
  const mismos = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((n) => b.includes(n))
  // Los comodines del enunciado, los de la fórmula y las variables: los mismos.
  if (!mismos(deEnunciado, deFormula) || !mismos(deFormula, nombres)) return 'calculada-comodines'
  // Que se pueda evaluar (la sintaxis): con valores que casi nunca anulan nada.
  try {
    evaluarFormula(formula, Object.fromEntries(nombres.map((n, i) => [n, 1.2345 + i * 0.731])))
  } catch {
    return 'calculada-formula'
  }
  // Diez juegos de valores dentro de los rangos: todos tienen que dar un número razonable.
  const aleatorio = aleatorioConSemilla(`u3:${formula}`)
  for (let i = 0; i < 10; i++) {
    const valores = Object.fromEntries(
      variables.map((v) => {
        const crudo = v.min + aleatorio() * (v.max - v.min)
        const d = Number.isInteger(v.decimals) ? v.decimals : 0
        return [v.name, Math.round(crudo * 10 ** d) / 10 ** d]
      }),
    )
    let resultado: number
    try {
      resultado = evaluarFormula(formula, valores)
    } catch {
      return 'calculada-valores'
    }
    if (!razonable(resultado)) return 'calculada-valores'
  }
  // La respuesta guardada sale de la fórmula con los valores sorteados.
  const valores = q.valores as Record<string, number> | undefined
  if (valores && typeof q.correctAnswer === 'number') {
    try {
      const esperada = evaluarFormula(formula, valores)
      const tolerancia = Math.max(Number(q.tolerance) || 0, 1e-9)
      if (Math.abs(esperada - q.correctAnswer) > tolerancia * Math.max(1, Math.abs(esperada))) return 'calculada-correcta'
    } catch {
      return 'calculada-formula'
    }
  }
  return null
}

function variasCorrectas(q: Record<string, unknown>): ProblemaDeCalidad | null {
  const opciones = Array.isArray(q.options) ? q.options : []
  const correctas = new Set(Array.isArray(q.correctAnswers) ? (q.correctAnswers as number[]) : [])
  if (correctas.size < 2 || opciones.length - correctas.size < 1) return 'varias-correctas-cantidad'
  if (algunParCon(opciones, pareceLaMisma)) return 'varias-correctas-repetida'
  return null
}

const SOLO = '(?<![\\p{L}\\d_])'
const FIN = '(?![\\p{L}\\d_])'

const sinTildes = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()

const EN_UNA_FRASE_DADA = new RegExp(
  `${SOLO}(?:en|de|segun|con)\\s+(?:la|el|las|los|esta|este)\\s+(?:oracion|oraciones|frase|verso|fragmento|enunciado|parrafo|expresion|refran|titulo)${FIN}`,
  'u',
)

/**
 * Ronda AJ · AJ3 — short_answer cuya respuesta aceptada ya está en el enunciado.
 * Medida contra las 225 preguntas de docs/calidad/qa-2026-11-30-externo.json:
 * dispara en 6 de 95 short_answer (Historia 4, Artística 2), revisadas a mano y
 * todas regalan el término: «sustitución de importaciones», «terrorismo de
 * Estado», «desarticulación social», «anacronismo», «sortija», «museo». Con el
 * filtro de falsos positivos se pierden 2 que antes atrapaba (Lengua:
 * «historia y discurso» y «hipótesis o postura central»): la respuesta aparece
 * dentro de una enumeración, igual que «¿París o Lyon?», que no se puede
 * distinguir sin falsos positivos. No cuenta si la respuesta está entre
 * comillas, si es una de varias opciones («X o Y») ni si el enunciado dice «en
 * la oración/frase/verso…» (identificar algo en un texto dado). Sólo mira
 * respuestas de texto de 4 letras o más, como palabra entera.
 */
function respuestaEnElEnunciado(q: Record<string, unknown>): ProblemaDeCalidad | null {
  if (q.type !== 'short_answer' || !Array.isArray(q.acceptedAnswers)) return null
  const crudo = String(q.question ?? '')
  // «En la oración "El perro ladra", ¿cuál es el verbo?»: identificar algo dentro de
  // una oración o un verso dado no regala nada, aunque la respuesta esté escrita.
  if (EN_UNA_FRASE_DADA.test(sinTildes(crudo))) return null
  const sinCitas = crudo.replace(/«[^»]*»|“[^”]*”|"[^"]*"|‘[^’]*’|'[^']{2,}'/g, ' ')
  const enunciado = ` ${sinTildes(sinCitas).replace(/[^\p{L}\p{N}\s,/]/gu, ' ').replace(/\s+/g, ' ')} `
  for (const a of q.acceptedAnswers) {
    if (!esTexto(a)) continue
    const n = normalizarPalabra(a)
    if (n.length < 4) continue
    const buscada = new RegExp(`${SOLO}${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}${FIN}`, 'gu')
    for (const m of enunciado.matchAll(buscada)) {
      const antes = enunciado.slice(0, m.index)
      const despues = enunciado.slice(m.index + m[0].length)
      // «¿París o Lyon?», «entre historia y discurso»: está como opción, no como definición.
      const enLista =
        /(?:\s|,|\/)(?:o|u|y|e|ni)\s*$/.test(antes) ||
        /^\s*\/|^(?:\s*,\s*[\p{L}\d]+(?:\s[\p{L}\d]+)?)*\s*,?\s+(?:o|u|y|e|ni)\s/u.test(despues)
      if (!enLista) return 'respuesta-en-el-enunciado'
    }
  }
  return null
}

const CITA_AL_INICIO = new RegExp(
  `^(?:un|el|este)\\s+(?:texto|fragmento|documento|autor|historiador)\\s+(?:plantea|sostiene|sugiere|afirma|senala|dice|describe|menciona|propone)${FIN}`,
  'u',
)
// Sólo los objetos que se miran: «figura» (retórica, geométrica) y «según» (según el mapa político) son demasiado ambiguos.
const MIRAR_UN_GRAFICO = new RegExp(
  `${SOLO}(?:observ\\p{L}*|mir\\p{L}*|analiz\\p{L}*|a partir d\\p{L}*)\\s+(?:el|este|ese|la|esta|esa)\\s+(?:grafico|imagen|diagrama|esquema|mapa(?!\\s+(?:politico|fisico|conceptual|mental))|foto|dibujo)${FIN}`,
  'u',
)
const EL_SIGUIENTE = new RegExp(
  `${SOLO}(?:(?:el|al|del|la)\\s+siguiente|el presente)\\s+(?:texto|fragmento|cita|poema|grafico|imagen|parrafo)${FIN}`,
  'u',
)

/** ¿El enunciado trae el texto? Entre comillas de cualquier tipo, o después de dos puntos y un salto de línea. */
function traeElTexto(crudo: string): boolean {
  return /[«»“”"‘’]/.test(crudo) || /'[^']{3,}'/.test(crudo) || /:\s*\n/.test(crudo)
}

/** ¿El enunciado describe lo que dice mirar? Cifras, una igualdad, emojis (Primario los usa de imagen) o «: algo». */
function traeLaDescripcion(crudo: string): boolean {
  // Un solo emoji al final es adorno ("…en una calle. 🏠"); dos seguidos o después de «:» son la imagen.
  return /\d|=|\p{Extended_Pictographic}{2}|:\s*\S{3,}/u.test(crudo)
}

/**
 * Ronda AJ · AJ3 — el enunciado remite a un texto, una cita o un gráfico que el
 * alumno no tiene. La pregunta no trae imágenes ni adjuntos: «Un texto plantea
 * que…» (el «texto» es una paráfrasis inventada), «observá el gráfico de f(x)»
 * (no hay gráfico) o «el siguiente fragmento» sin fragmento. No dispara si el
 * enunciado trae el texto (comillas o «:» + salto de línea) ni si describe lo que
 * hay que mirar (cifras, «=», emojis, «: algo»).
 * Medida contra las 225 de docs/calidad/qa-2026-11-30-externo.json: dispara en
 * 16 preguntas (13 «Un texto plantea/sostiene/sugiere…» de Historia, 1
 * «Observá este gráfico» de Primario y 2 «Observá el gráfico de f(x)» de
 * Superior), ninguna con el texto adentro. De las 13 de Historia, 2
 * («sustitución de importaciones» y «terrorismo de Estado») las informa antes
 * la regla de respuesta-en-el-enunciado: por eso `problemaDeCalidad` devuelve
 * 14 de este tipo y 6 del otro (20 en total de 225, 8,9 %). Las ~20 que dicen
 * «texto argumentativo/expositivo» como género NO disparan.
 */
function citaSinTexto(q: Record<string, unknown>): ProblemaDeCalidad | null {
  const crudo = String(q.question ?? '')
  const t = sinTildes(crudo).replace(/\s+/g, ' ').trim()
  if (CITA_AL_INICIO.test(t) && !traeElTexto(crudo)) return 'cita-sin-texto'
  if (MIRAR_UN_GRAFICO.test(t) && !traeLaDescripcion(crudo) && !traeElTexto(crudo)) return 'cita-sin-texto'
  if (EL_SIGUIENTE.test(t) && !traeElTexto(crudo)) return 'cita-sin-texto'
  return null
}

/** El problema de calidad de una pregunta de tipo Moodle, o null si sirve (o si no es de estos tipos). */
export function problemaDeCalidad(q: Record<string, unknown>): ProblemaDeCalidad | null {
  const general = respuestaEnElEnunciado(q) ?? citaSinTexto(q)
  if (general) return general
  switch (q.type) {
    case 'matching':
      return emparejamiento(q)
    case 'ordering':
      return ordenamiento(q)
    case 'gapselect':
    case 'ddwtos':
      return huecos(q)
    case 'missing_word':
      return palabraFaltante(q)
    case 'calculated':
      return calculada(q)
    case 'multiple_response':
      return variasCorrectas(q)
    default:
      return null
  }
}
