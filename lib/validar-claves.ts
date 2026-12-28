/**
 * CF1: reglas deterministas (sin IA) sobre las claves y los distractores de una
 * pregunta ya armada. Sirven para auditar lo guardado (`scripts/qa/auditar-claves-guardadas.ts`)
 * y, si algún día hace falta, para filtrar lo recién generado.
 *
 * Son funciones puras: reciben la pregunta tal como se guarda (puede ser una
 * anterior a la migración 013, sin `type`) y devuelven los hallazgos. No
 * arreglan nada. Lo que ya existe se reusa: `normalizeQuestion` para las
 * preguntas legadas, `leerNumero` y `numerosCoinciden` para las numéricas.
 */
import { normalizeQuestion } from './normalize-questions'
import { leerNumero, numerosCoinciden } from './leer-numero'
import { isNumericallyEquivalent, parseNumericAnswer } from './numeric-answer'
import type { Question } from './types'

export type ReglaDeClave =
  | 'clave_fuera_de_opciones'
  | 'clave_no_unica'
  | 'opciones_duplicadas'
  | 'opciones_casi_duplicadas'
  | 'distractor_igual_a_clave'
  | 'ninguna_o_todas_con_otra_correcta'
  | 'verdadero_falso_clave_no_booleana'
  | 'verdadero_falso_explicacion_contradice'
  | 'verdadero_falso_dos_afirmaciones'
  | 'verdadero_falso_doble_negacion'
  | 'numerica_sin_numero'
  | 'numerica_tolerancia_absurda'
  | 'explicacion_nombra_otra_opcion'
  | 'corta_aceptadas_distintas'
  | 'explicacion_da_otro_numero'
  | 'sesgo_de_longitud'

export const REGLAS_DE_CLAVE: readonly ReglaDeClave[] = [
  'clave_fuera_de_opciones',
  'clave_no_unica',
  'opciones_duplicadas',
  'opciones_casi_duplicadas',
  'distractor_igual_a_clave',
  'ninguna_o_todas_con_otra_correcta',
  'verdadero_falso_clave_no_booleana',
  'verdadero_falso_explicacion_contradice',
  'verdadero_falso_dos_afirmaciones',
  'verdadero_falso_doble_negacion',
  'numerica_sin_numero',
  'numerica_tolerancia_absurda',
  'explicacion_nombra_otra_opcion',
  'corta_aceptadas_distintas',
  'explicacion_da_otro_numero',
  'sesgo_de_longitud',
]

export const MOTIVO_DE_CLAVE: Record<ReglaDeClave, string> = {
  clave_fuera_de_opciones: 'la clave no apunta a ninguna de las opciones',
  clave_no_unica: 'no hay una sola opción correcta marcada',
  opciones_duplicadas: 'dos opciones son iguales',
  opciones_casi_duplicadas: 'dos opciones son casi iguales',
  distractor_igual_a_clave: 'un distractor es igual a la clave',
  ninguna_o_todas_con_otra_correcta: '«ninguna» o «todas» conviven con otra opción correcta',
  verdadero_falso_clave_no_booleana: 'verdadero o falso con una clave que no es verdadero ni falso',
  verdadero_falso_explicacion_contradice: 'la explicación dice lo contrario de la respuesta marcada',
  verdadero_falso_dos_afirmaciones: 'hay dos afirmaciones en una sola',
  verdadero_falso_doble_negacion: 'la afirmación tiene una doble negación',
  numerica_sin_numero: 'numérica sin un número legible como clave',
  numerica_tolerancia_absurda: 'numérica con una tolerancia que acepta cualquier cosa o es inválida',
  explicacion_nombra_otra_opcion: 'la explicación nombra a otra opción como la correcta',
  corta_aceptadas_distintas: 'las respuestas aceptadas incluyen dos números distintos',
  explicacion_da_otro_numero: 'la explicación llega a un número distinto de la clave',
  sesgo_de_longitud: 'la correcta es claramente la opción más larga',
}

export interface HallazgoDeClave {
  regla: ReglaDeClave
  detalle: string
}

/** Lo que miran las reglas: la pregunta guardada, sin garantías sobre sus campos. */
type Cruda = Record<string, unknown>

// ─── Texto ───────────────────────────────────────────────────────────────────

/** Minúsculas, sin tildes, sin signos, sin espacios repetidos. */
export function normalizarOpcion(texto: unknown): string {
  return String(texto ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    // El menos tipográfico y el guion son el mismo signo: «−5» no es «5».
    .replace(/[\u2212\u2013\u2014]/g, '-')
    // Comillas y signos de apertura o énfasis; los operadores y el LaTeX se conservan.
    .replace(/[“”«»"'¡¿!?]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.,;:]+$/u, '')
}

function distancia(a: string, b: string): number {
  if (a === b) return 0
  const previa = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    let anterior = previa[0]
    previa[0] = i
    for (let j = 1; j <= b.length; j++) {
      const tmp = previa[j]
      previa[j] = Math.min(previa[j] + 1, previa[j - 1] + 1, anterior + (a[i - 1] === b[j - 1] ? 0 : 1))
      anterior = tmp
    }
  }
  return previa[b.length]
}

const numerosDe = (t: string): string => (t.match(/\d+(?:[.,]\d+)?/g) ?? []).join('|')

/**
 * ¿Dos opciones ya normalizadas son «casi» la misma? Sí si se parecen al 95 % o más,
 * son largas (con textos cortos un carácter es mucho; una palabra distinta en una oración suele ser el distractor a propósito) y tienen los mismos números:
 * «12 cm» y «13 cm» son distintas, «el sol es una estrella» y «el sol es una estrella.» no.
 */
export function sonCasiIguales(a: string, b: string): boolean {
  if (!a || !b || a === b) return false
  if (Math.min(a.length, b.length) < 20) return false
  if (numerosDe(a) !== numerosDe(b)) return false
  const similitud = 1 - distancia(a, b) / Math.max(a.length, b.length)
  return similitud >= 0.95
}

const NINGUNA_O_TODAS =
  /^(ningun[ao]s?|todas?|todos?)( de (las|los|ellas|ellos)( anteriores| opciones| respuestas| afirmaciones)?| las (anteriores|opciones|respuestas|afirmaciones)| anteriores)?( (es|son))?( (correctas?|verdaderas?|validas?))?$|^(ambas|ambos)( opciones)?( (son))?( correctas?)?$/u

export function esNingunaOTodas(texto: unknown): boolean {
  return NINGUNA_O_TODAS.test(normalizarOpcion(texto))
}

const LETRAS = 'ABCDEFGHIJ'

// ─── Lectura de la pregunta ──────────────────────────────────────────────────

interface Leida {
  tipo: string
  opciones: string[]
  clave: unknown
  explicacion: string
  cruda: Cruda
}

const TIPOS_CON_OPCIONES = ['multiple_choice', 'missing_word']

function leer(pregunta: unknown): Leida | null {
  if (!pregunta || typeof pregunta !== 'object') return null
  // Las anteriores a la migración 013 no traen `type`: eran todas de opción múltiple.
  const normalizada = normalizeQuestion(pregunta as Question) as unknown as Cruda
  const opciones = Array.isArray(normalizada.options) ? (normalizada.options as unknown[]).map((o) => String(o ?? '')) : []
  return {
    tipo: String(normalizada.type ?? 'multiple_choice'),
    opciones,
    clave: normalizada.correctAnswer,
    explicacion: typeof normalizada.explanation === 'string' ? normalizada.explanation : '',
    cruda: normalizada,
  }
}

/** Índice de la clave en una de opción múltiple, o `null` si no es un índice válido. */
function indiceDeClave(l: Leida): number | null {
  const c = l.clave
  if (typeof c === 'number' && Number.isInteger(c) && c >= 0 && c < l.opciones.length) return c
  return null
}

// ─── Reglas ──────────────────────────────────────────────────────────────────

function claveEnOpciones(l: Leida): HallazgoDeClave[] {
  if (!TIPOS_CON_OPCIONES.includes(l.tipo)) return []
  if (Array.isArray(l.clave)) return [] // la cubre `clave_no_unica`
  if (l.opciones.length === 0) return [{ regla: 'clave_fuera_de_opciones', detalle: 'sin opciones' }]
  if (indiceDeClave(l) === null) {
    return [{ regla: 'clave_fuera_de_opciones', detalle: `clave ${JSON.stringify(l.clave) ?? 'ausente'} con ${l.opciones.length} opciones` }]
  }
  return []
}

function unaSolaCorrecta(l: Leida): HallazgoDeClave[] {
  if (l.tipo === 'multiple_response') {
    const c = l.cruda.correctAnswers
    const n = Array.isArray(c) ? new Set(c).size : 0
    return n < 2 ? [{ regla: 'clave_no_unica', detalle: `multiple_response con ${n} correctas` }] : []
  }
  if (!TIPOS_CON_OPCIONES.includes(l.tipo)) return []
  if (Array.isArray(l.clave)) return [{ regla: 'clave_no_unica', detalle: `clave con ${l.clave.length} valores` }]
  if (Array.isArray(l.cruda.correctAnswers) && (l.cruda.correctAnswers as unknown[]).length > 1) {
    return [{ regla: 'clave_no_unica', detalle: 'opción múltiple con varias correctas' }]
  }
  if (l.clave === undefined || l.clave === null) return [{ regla: 'clave_no_unica', detalle: 'sin clave' }]
  return []
}

function duplicadas(l: Leida): HallazgoDeClave[] {
  if (![...TIPOS_CON_OPCIONES, 'multiple_response'].includes(l.tipo)) return []
  const claves = new Set<number>()
  if (l.tipo === 'multiple_response' && Array.isArray(l.cruda.correctAnswers)) {
    for (const c of l.cruda.correctAnswers as unknown[]) if (typeof c === 'number') claves.add(c)
  } else {
    const k = indiceDeClave(l)
    if (k !== null) claves.add(k)
  }
  const norm = l.opciones.map(normalizarOpcion)
  const hallazgos: HallazgoDeClave[] = []
  for (let i = 0; i < norm.length; i++) {
    for (let j = i + 1; j < norm.length; j++) {
      if (!norm[i] && !norm[j]) {
        hallazgos.push({ regla: 'opciones_duplicadas', detalle: `opciones ${LETRAS[i]} y ${LETRAS[j]} vacías` })
      } else if (norm[i] === norm[j]) {
        // Un distractor igual a la clave es otro defecto, con su propia regla.
        if (claves.has(i) !== claves.has(j)) {
          hallazgos.push({ regla: 'distractor_igual_a_clave', detalle: `opción ${LETRAS[claves.has(i) ? j : i]} igual a la clave` })
        } else {
          hallazgos.push({ regla: 'opciones_duplicadas', detalle: `opciones ${LETRAS[i]} y ${LETRAS[j]} iguales` })
        }
      } else if (sonCasiIguales(norm[i], norm[j])) {
        hallazgos.push({ regla: 'opciones_casi_duplicadas', detalle: `opciones ${LETRAS[i]} y ${LETRAS[j]} casi iguales` })
      }
    }
  }
  return hallazgos
}

function ningunaOTodas(l: Leida): HallazgoDeClave[] {
  if (!TIPOS_CON_OPCIONES.includes(l.tipo) && l.tipo !== 'multiple_response') return []
  const comodines = l.opciones.map((o, i) => (esNingunaOTodas(o) ? i : -1)).filter((i) => i >= 0)
  if (comodines.length === 0) return []
  if (l.tipo === 'multiple_response') {
    const c = Array.isArray(l.cruda.correctAnswers) ? (l.cruda.correctAnswers as unknown[]) : []
    const conComodin = c.some((i) => typeof i === 'number' && comodines.includes(i))
    return conComodin && c.length > 1
      ? [{ regla: 'ninguna_o_todas_con_otra_correcta', detalle: 'un comodín está entre varias correctas' }]
      : []
  }
  const k = indiceDeClave(l)
  const hallazgos: HallazgoDeClave[] = []
  // «Ninguna» y «todas» a la vez: una de las dos tiene que ser falsa y la otra no puede ser la clave sola.
  const ningunas = comodines.filter((i) => /ningun/.test(normalizarOpcion(l.opciones[i])))
  const todas = comodines.filter((i) => !ningunas.includes(i))
  if (ningunas.length > 0 && todas.length > 0) {
    hallazgos.push({ regla: 'ninguna_o_todas_con_otra_correcta', detalle: '«ninguna» y «todas» en la misma pregunta' })
  }
  // La clave es «ninguna»/«todas» y la explicación da por buena a otra opción por su letra.
  if (k !== null && comodines.includes(k)) {
    const otra = letraNombradaComoCorrecta(l.explicacion, l.opciones.length)
    if (otra !== null && otra !== k) {
      hallazgos.push({ regla: 'ninguna_o_todas_con_otra_correcta', detalle: `la clave es un comodín y la explicación nombra ${LETRAS[otra]}` })
    }
  }
  return hallazgos
}

function verdaderoFalso(l: Leida): HallazgoDeClave[] {
  if (l.tipo !== 'true_false') return []
  return typeof l.clave === 'boolean'
    ? []
    : [{ regla: 'verdadero_falso_clave_no_booleana', detalle: `clave de tipo ${l.clave === null ? 'null' : typeof l.clave}` }]
}

// ─── L31 (C467) · Verdadero/falso ────────────────────────────────────────────
// Salen de lo que encontró F8. Valen para toda la generación, así que ante la duda no marcan.

/** Lo que va entre comillas es una cita: no dice nada de la afirmación. */
const CITA = /«[^»]*»|“[^”]*”|"[^"]*"/g
/** El veredicto puede ir seguido de puntuación o de su porqué; «es falsa la idea de…» o «sería falsa si…» no cuentan. */
const FIN_DE_VEREDICTO = String.raw`(?=\s*(?:$|[.,;:!)*_])|\s+(?:porque|ya que|pues|dado que|puesto que)(?!\p{L}))`
const PALABRA_DE_VEREDICTO = String.raw`(falsa|falso|incorrecta|incorrecto|verdadera|verdadero|correcta|correcto|cierta|cierto)`
/** La primera palabra de la explicación: «Falso.», «Verdadero:», «No es cierto.», «Es falsa, porque…». */
const VEREDICTO_AL_EMPEZAR = new RegExp(String.raw`^[\s*_]*(?:(no)\s+es\s+|es\s+)?${PALABRA_DE_VEREDICTO}[*_]*(?=\s*(?:$|[.,;:!]))`, 'iu')
/** «La afirmación es falsa», al principio de una oración (así «quien diga que la afirmación es falsa» no cuenta). */
const VEREDICTO_SOBRE_LA_AFIRMACION = new RegExp(
  String.raw`(?:^|[.!?\n])[\s*_]*(?:(?:por lo tanto|por eso|entonces|así que|en consecuencia|por ende),?\s+)?` +
    String.raw`(?:(?:la|esta)\s+(?:afirmación|proposición|frase|oración)|(?:el|este)\s+enunciado)\s+(no\s+)?(?:es|resulta)\s+` +
    PALABRA_DE_VEREDICTO +
    FIN_DE_VEREDICTO,
  'giu',
)

/** ¿La explicación da la afirmación por verdadera (`true`) o por falsa (`false`)? Una entrada por cada vez que lo dice. */
function veredictosDeLaExplicacion(explicacion: string): boolean[] {
  const t = explicacion.trim()
  const sinCitas = t.replace(CITA, ' … ')
  const dichos: RegExpMatchArray[] = [...sinCitas.matchAll(VEREDICTO_SOBRE_LA_AFIRMACION)]
  const primero = sinCitas.match(VEREDICTO_AL_EMPEZAR)
  if (primero) dichos.push(primero)
  return dichos.map((m) => /^(?:verdader|correct|ciert)/iu.test(m[2]) !== Boolean(m[1]))
}

/** Verbos conjugados frecuentes en una afirmación. Lista cerrada a propósito: un sustantivo tomado por verbo frena de más. */
const VERBO = new RegExp(
  String.raw`(?<!\p{L})(?:es|son|era|eran|fue|fueron|está|están|estaba|tiene|tienen|tenía|hay|había|existe|existen|existía|puede|pueden|` +
    String.raw`produce|producen|consume|consumen|absorbe|absorben|libera|liberan|forma|forman|contiene|contienen|posee|poseen|ocurre|ocurren|` +
    String.raw`necesita|necesitan|realiza|realizan|permite|permiten|aumenta|aumentan|disminuye|disminuyen|transforma|transforman|` +
    String.raw`pertenece|pertenecen|presenta|presentan|genera|generan|se\s+\p{L}+[ae]n?|\p{L}{3,}(?:ó|aron|ieron))(?!\p{L})`,
  'u',
)
/** El segundo lado trae su verbo, con su sujeto («y el azufre es…») o sin él («y libera…»), sin una relativa en el medio. */
const OTRA_AFIRMACION = new RegExp(String.raw`^\s*(?:(?!que(?!\p{L}))[^\s,.]+\s+){0,4}?` + VERBO.source, 'u')
/** En una condición o una comparación, el «y» no separa dos afirmaciones. */
const ATA_LAS_DOS_PARTES = /(?<!\p{L})(?:si|cuando|mientras|tanto|entre|aunque|porque)(?!\p{L})/u

function sonDosAfirmaciones(afirmacion: string): boolean {
  const t = afirmacion.toLowerCase().replace(CITA, ' … ').replace(/\$[^$]*\$/g, ' … ')
  if (ATA_LAS_DOS_PARTES.test(t)) return false
  for (const corte of t.matchAll(/;|,?\s+pero\s+|\s+y\s+/gu)) {
    const antes = t.slice(0, corte.index)
    const despues = t.slice(corte.index + corte[0].length)
    // Con un «que» antes, el «y» puede ser de la relativa («el número que es par y mayor que 2 no es primo»).
    if (corte[0].trim() === 'y' && /(?<!\p{L})que(?!\p{L})/u.test(antes)) continue
    if (VERBO.test(antes) && OTRA_AFIRMACION.test(despues)) return true
  }
  return false
}

const DOBLE_NEGACION: readonly RegExp[] = [
  // C469: «no … nunca / nada / nadie» es la negación normal del castellano y no se marca; al revés («nunca … no») sí.
  /(?<!\p{L})(?:nunca|jamás)\s+(?:[^\s.,;:]+\s+){0,4}?no(?!\p{L})/u,
  /(?<!\p{L})no\s+es\s+(?:falso|falsa|incorrecto|incorrecta|imposible)(?!\p{L})/u,
  /(?<!\p{L})no\s+(?:deja|dejan)\s+de\s+ser(?!\p{L})/u,
  /(?<!\p{L})no\s+es\s+(?:cierto|verdad)\s+que\s+[^.;]*?(?<!\p{L})no(?!\p{L})/u,
]

function redaccionDeVerdaderoFalso(l: Leida): HallazgoDeClave[] {
  if (l.tipo !== 'true_false') return []
  const afirmacion = String(l.cruda.question ?? '')
  const hallazgos: HallazgoDeClave[] = []
  if (typeof l.clave === 'boolean' && veredictosDeLaExplicacion(l.explicacion).some((v) => v !== l.clave)) {
    hallazgos.push({ regla: 'verdadero_falso_explicacion_contradice', detalle: `la clave es ${l.clave ? 'verdadero' : 'falso'} y la explicación dice lo contrario` })
  }
  if (sonDosAfirmaciones(afirmacion)) hallazgos.push({ regla: 'verdadero_falso_dos_afirmaciones', detalle: 'dos afirmaciones unidas' })
  if (DOBLE_NEGACION.some((p) => p.test(afirmacion.toLowerCase()))) hallazgos.push({ regla: 'verdadero_falso_doble_negacion', detalle: 'doble negación' })
  return hallazgos
}

function numerica(l: Leida): HallazgoDeClave[] {
  if (l.tipo !== 'numeric') return []
  const c = l.clave
  const numero = typeof c === 'number' ? (Number.isFinite(c) ? c : null) : typeof c === 'string' ? leerNumero(c) : null
  if (numero === null) return [{ regla: 'numerica_sin_numero', detalle: `clave ${typeof c === 'string' ? 'ilegible' : typeof c}` }]
  const tol = l.cruda.tolerance
  if (tol === undefined || tol === null || tol === 0) return []
  const t = Number(tol)
  if (!Number.isFinite(t) || t < 0) return [{ regla: 'numerica_tolerancia_absurda', detalle: 'tolerancia inválida' }]
  // «Absurda»: acepta el cero (o un 25 % de más) cuando la clave no lo es. Usa la misma comparación que corrige.
  const lejano = numero === 0 ? 1 : numero * 1.25
  if (numerosCoinciden(numero, lejano, t) || (numero !== 0 && numerosCoinciden(numero, 0, t))) {
    return [{ regla: 'numerica_tolerancia_absurda', detalle: `tolerancia ${t} sobre clave ${numero}` }]
  }
  return []
}

/**
 * La letra que la explicación da por correcta: «la correcta es la B», «opción C es la correcta»,
 * «respuesta correcta: B)». `null` si no nombra ninguna.
 */
export function letraNombradaComoCorrecta(explicacion: string, cantidad: number): number | null {
  const t = String(explicacion ?? '')
  const patrones = [
    /(?:opci[oó]n|respuesta|alternativa|inciso)\s+(?:correcta\s*(?:es|:)?\s*(?:la\s+)?(?:opci[oó]n\s+)?)\(?([A-J])\b/iu,
    /(?:la\s+)?(?:correcta|respuesta correcta)\s+(?:es|ser[ií]a)\s+(?:la\s+)?(?:opci[oó]n\s+)?\(?([A-J])\b/iu,
    /(?:opci[oó]n|alternativa|inciso)\s+\(?([A-J])\)?\s+es\s+(?:la\s+)?(?:correcta|verdadera|acertada)/iu,
  ]
  for (const p of patrones) {
    const m = t.match(p)
    if (m) {
      const i = LETRAS.indexOf(m[1].toUpperCase())
      if (i >= 0 && i < cantidad) return i
    }
  }
  return null
}

function explicacion(l: Leida): HallazgoDeClave[] {
  if (l.tipo !== 'multiple_choice') return []
  const k = indiceDeClave(l)
  if (k === null) return []
  const letra = letraNombradaComoCorrecta(l.explicacion, l.opciones.length)
  if (letra !== null && letra !== k) {
    return [{ regla: 'explicacion_nombra_otra_opcion', detalle: `la clave es ${LETRAS[k]} y la explicación dice ${LETRAS[letra]}` }]
  }
  // «La respuesta correcta es <texto de otra opción>».
  const m = l.explicacion.match(/(?:respuesta|opci[oó]n)\s+correcta\s+es\s*:?\s*[«"“]?([^.»"”\n]{1,80})/iu)
  if (m) {
    const dicha = normalizarOpcion(m[1])
    const norm = l.opciones.map(normalizarOpcion)
    const coincide = norm.findIndex((o) => o.length >= 1 && (dicha === o || dicha.startsWith(o + ' ')))
    if (coincide >= 0 && coincide !== k && norm[coincide] !== norm[k]) {
      return [{ regla: 'explicacion_nombra_otra_opcion', detalle: `la clave es ${LETRAS[k]} y la explicación dice el texto de ${LETRAS[coincide]}` }]
    }
  }
  return []
}

// ─── L13.3 · Números escritos en las cortas y en la explicación ──────────────

/** Los valores que puede querer decir un número escrito: «25%» vale 0,25 y también el 25 de quien no puso el signo. */
function lecturasDe(texto: string): number[] {
  const v = parseNumericAnswer(texto)
  if (v === null) return []
  return texto.includes('%') ? [v, v * 100] : [v]
}

/** ¿Es el mismo número? Con el margen con el que se corrige (un redondeo de 1/3 no es «otro número»). */
function mismoNumero(a: number[], b: number[], tolerancia?: number): boolean {
  return a.some((x) => b.some((y) => isNumericallyEquivalent(x, y, tolerancia) || isNumericallyEquivalent(y, x, tolerancia)))
}

/** Decimales con los que está escrito; una fracción es exacta. */
function decimalesDe(texto: string): number {
  const t = sinSeparador(texto).replace(/\\?%/g, '')
  if (/\/|frac/.test(t)) return Infinity
  // El punto de miles («13.500») no es decimal.
  if (/^-?[1-9]\d{0,2}(?:\.\d{3})+$/.test(t)) return 0
  return t.match(/\.(\d+)$/)?.[1].length ?? 0
}

const redondeado = (v: number, decimales: number): number => Math.sign(v) * Math.round(Math.abs(v) * 10 ** decimales + 1e-9)

/** ¿Una es la otra redondeada, o la misma ×100 (con y sin «%»)? Ante la duda, son la misma. */
function mismaAceptada(a: { texto: string; lecturas: number[] }, b: { texto: string; lecturas: number[] }): boolean {
  if (sinSeparador(a.texto) === sinSeparador(b.texto) || mismoNumero(a.lecturas, b.lecturas)) return true
  // La última lectura es el número tal como está escrito.
  const x = a.lecturas[a.lecturas.length - 1]
  const y = b.lecturas[b.lecturas.length - 1]
  if (mismoNumero([x], [y * 100]) || mismoNumero([x * 100], [y])) return true
  const d = Math.min(decimalesDe(a.texto), decimalesDe(b.texto))
  return Number.isFinite(d) && redondeado(x, d) === redondeado(y, d)
}

/** Las respuestas aceptadas de una corta que se leen como número. */
function numerosAceptados(l: Leida): { texto: string; lecturas: number[] }[] {
  const aceptadas = l.cruda.acceptedAnswers
  if (l.tipo !== 'short_answer' || !Array.isArray(aceptadas)) return []
  return (aceptadas as unknown[])
    .map((a) => ({ texto: String(a ?? ''), lecturas: lecturasDe(String(a ?? '')) }))
    .filter((n) => n.lecturas.length > 0)
}

/** «3,141» y «3.141»: mismos dígitos y cambia solo el separador. No se sabe si es de miles o decimal. */
const sinSeparador = (t: string): string => t.replace(/\{,\}/g, ',').replace(/[$\s]/g, '').replace(/,/g, '.')

function cortaConDosNumeros(l: Leida): HallazgoDeClave[] {
  const numeros = numerosAceptados(l)
  const distintos = numeros.some((a, i) =>
    numeros.slice(i + 1).some((b) => !mismaAceptada(a, b)),
  )
  return distintos ? [{ regla: 'corta_aceptadas_distintas', detalle: 'dos aceptadas son números distintos' }] : []
}

/** Solo estas frases anuncian el resultado; «el último número después de =» da demasiados falsos positivos. */
const FRASE_DE_RESULTADO = /(?:\bla respuesta(?: correcta)?|\bel resultado(?: final)?) es\b\s*:?\s*\$*\s*/giu

const NUMERO_DICHO = /^(?:-?\\[dt]?frac\s*\{[^{}]*\}\s*\{[^{}]*\}|-?\d+(?:[.,]\d+)*(?:\s*\/\s*\d+(?:[.,]\d+)*)?)(?:\s*\\?%)?/u

/** Lo que sigue al número dice que no era el final: una cuenta, una segunda solución, un mixto o «millones». */
const SIGUE_LA_CUENTA = new RegExp(
  [
    String.raw`^[\p{L}\d_^(]`, // pegado: «5x», «2^3», «2(»
    String.raw`^[.,:]\d`, // «3:30»
    String.raw`^\s*\$*\s*[-+*/=·×÷^]`,
    String.raw`^\s*\\(?:times|cdot|div|pm|sqrt|pi|frac)`,
    String.raw`^\s+\d`, // «1 1/2», «10 000»
    String.raw`^\s+(?:x|por|más|menos|entre|dividido|o|y)\s+\$*-?\d`,
    String.raw`^\s+(?:mil|millón|millones|billón|billones)(?!\p{L})`,
  ].join('|'),
  'iu',
)

/** Dónde termina una oración. El «;» no corta: «es 12; luego… queda 4» es una sola idea. */
const FIN_DE_ORACION = /[.!?](?=\s|$)|\n/g
/** Antes de la frase, en su oración: se está contando un error o una apariencia, no el resultado. */
const PONE_EN_DUDA = /(?<!\p{L})(?:pensar|creer|parecer|no|podrías)(?!\p{L})/iu
const CADA_NUMERO = new RegExp(NUMERO_DICHO.source.slice(1), 'gu')

/**
 * El resultado que anuncia la ÚLTIMA de las frases, con los números de su oración. `null` ante cualquier duda:
 * sin número, seguido de una cuenta o de «de cada», o puesto en duda.
 */
function resultadoAnunciado(explicacion: string): { texto: string; lecturas: number[]; enLaOracion: number[] } | null {
  // Menos tipográfico y coma decimal de LaTeX (`7{,}5`), para que el número se lea entero.
  const t = explicacion.replace(/\u2212/g, '-').replace(/\{,\}/g, ',')
  const frase = [...t.matchAll(FRASE_DE_RESULTADO)].pop()
  if (!frase) return null
  const desde = frase.index + frase[0].length
  const resto = t.slice(desde)
  const texto = resto.match(NUMERO_DICHO)?.[0]
  if (!texto) return null
  const despues = resto.slice(texto.length)
  if (SIGUE_LA_CUENTA.test(despues) || /^\s*\$*\s*de cada(?!\p{L})/iu.test(despues)) return null
  const cortes = [...t.matchAll(FIN_DE_ORACION)].map((m) => m.index)
  const inicio = (cortes.filter((c) => c < frase.index).pop() ?? -1) + 1
  if (PONE_EN_DUDA.test(t.slice(inicio, frase.index))) return null
  const fin = cortes.find((c) => c >= desde) ?? t.length
  const enLaOracion = (t.slice(inicio, fin).match(CADA_NUMERO) ?? []).flatMap(lecturasDe)
  return { texto, lecturas: lecturasDe(texto), enLaOracion }
}

function otroNumeroEnLaExplicacion(l: Leida): HallazgoDeClave[] {
  let claves: number[][] = []
  let tolerancia: number | undefined
  if (l.tipo === 'numeric') {
    const c = l.clave
    const numero = typeof c === 'number' ? (Number.isFinite(c) ? c : null) : typeof c === 'string' ? (parseNumericAnswer(c) ?? leerNumero(c)) : null
    if (numero === null) return [] // la cubre `numerica_sin_numero`
    claves = [typeof c === 'string' && c.includes('%') ? [numero, numero * 100] : [numero]]
    const t = Number(l.cruda.tolerance)
    if (t > 0) tolerancia = t
  } else {
    claves = numerosAceptados(l).map((n) => n.lecturas)
  }
  if (claves.length === 0) return []
  const dicho = resultadoAnunciado(l.explicacion)
  if (!dicho || dicho.lecturas.length === 0) return []
  // Con un «%» de por medio, 0,25 y 25 pueden ser lo mismo.
  const conPorcentaje = [l.explicacion, String(l.clave ?? ''), String(l.cruda.question ?? '')].some((x) => x.includes('%'))
  const dichos = [...dicho.lecturas, ...dicho.enLaOracion]
  const candidatos = conPorcentaje ? dichos.flatMap((v) => [v, v * 100, v / 100]) : dichos
  if (claves.some((k) => mismoNumero(candidatos, k, tolerancia))) return []
  return [{ regla: 'explicacion_da_otro_numero', detalle: `la explicación dice ${dicho.texto}` }]
}

/** La correcta es la más larga por un margen claro: al menos 1,5 veces el promedio de las demás y 12 caracteres de más. */
export const FACTOR_DE_LONGITUD = 1.5
export const MARGEN_DE_LONGITUD = 12

function longitud(l: Leida): HallazgoDeClave[] {
  if (l.tipo !== 'multiple_choice') return []
  const k = indiceDeClave(l)
  if (k === null || l.opciones.length < 3) return []
  const largos = l.opciones.map((o) => o.trim().length)
  const otras = largos.filter((_, i) => i !== k)
  const promedio = otras.reduce((a, b) => a + b, 0) / otras.length
  const masLargaDeLasOtras = Math.max(...otras)
  if (largos[k] > masLargaDeLasOtras && largos[k] >= promedio * FACTOR_DE_LONGITUD && largos[k] - promedio >= MARGEN_DE_LONGITUD) {
    return [{ regla: 'sesgo_de_longitud', detalle: `la clave mide ${largos[k]} y las demás ${Math.round(promedio)} en promedio` }]
  }
  return []
}

/** Todas las reglas de una pregunta. Una pregunta rota o vacía no tira: devuelve lo que pueda. */
export function auditarClave(pregunta: unknown): HallazgoDeClave[] {
  const l = leer(pregunta)
  if (!l) return []
  return [
    ...claveEnOpciones(l),
    ...unaSolaCorrecta(l),
    ...duplicadas(l),
    ...ningunaOTodas(l),
    ...verdaderoFalso(l),
    ...redaccionDeVerdaderoFalso(l),
    ...numerica(l),
    ...explicacion(l),
    ...cortaConDosNumeros(l),
    ...otroNumeroEnLaExplicacion(l),
    ...longitud(l),
  ]
}

/** ¿La pregunta es una en la que las reglas de claves tienen algo que mirar? (opción múltiple, V/F, numérica o corta). */
export function tipoAuditable(pregunta: unknown): string | null {
  const l = leer(pregunta)
  if (!l) return null
  return ['multiple_choice', 'missing_word', 'multiple_response', 'true_false', 'numeric', 'short_answer'].includes(l.tipo) ? l.tipo : null
}

// ─── Sobre el conjunto ───────────────────────────────────────────────────────

/** Valor crítico de chi-cuadrado al 5 % según los grados de libertad (opciones − 1). */
const CRITICO_5: Record<number, number> = { 1: 3.84, 2: 5.99, 3: 7.81, 4: 9.49, 5: 11.07, 6: 12.59, 7: 14.07, 8: 15.51, 9: 16.92 }

/** Con menos preguntas por cantidad de opciones, la distribución no dice nada. */
export const MINIMO_PARA_POSICION = 20

export interface SesgoDePosicion {
  /** Cantidad de opciones de las preguntas que se miraron. */
  opciones: number
  n: number
  /** Cuántas veces fue correcta cada posición. */
  conteo: number[]
  esperado: number
  chi2: number
  /** `null` si N es chico para decidir. */
  sesgado: boolean | null
  /** Posición (0-based) más repetida. */
  masRepetida: number
}

/**
 * Sesgo de posición: ¿la letra correcta se reparte parejo? Se calcula sobre el conjunto, por cantidad de opciones
 * (cuatro opciones y cinco no se mezclan). Una pregunta sola no tiene posición «sesgada».
 */
export function sesgoDePosicion(preguntas: unknown[]): SesgoDePosicion[] {
  const porCantidad = new Map<number, number[]>()
  for (const p of preguntas) {
    const l = leer(p)
    if (!l || l.tipo !== 'multiple_choice') continue
    const k = indiceDeClave(l)
    if (k === null || l.opciones.length < 2) continue
    const conteo = porCantidad.get(l.opciones.length) ?? new Array(l.opciones.length).fill(0)
    conteo[k]++
    porCantidad.set(l.opciones.length, conteo)
  }
  return [...porCantidad.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([opciones, conteo]) => {
      const n = conteo.reduce((a, b) => a + b, 0)
      const esperado = n / opciones
      const chi2 = conteo.reduce((acc, c) => acc + (c - esperado) ** 2 / esperado, 0)
      const critico = CRITICO_5[opciones - 1]
      return {
        opciones,
        n,
        conteo,
        esperado,
        chi2,
        sesgado: n < MINIMO_PARA_POSICION || critico === undefined ? null : chi2 > critico,
        masRepetida: conteo.indexOf(Math.max(...conteo)),
      }
    })
}

/**
 * Sesgo de longitud sobre el conjunto: qué parte de las preguntas tiene a la correcta como la más larga,
 * contra lo que daría el azar (1 sobre la cantidad de opciones).
 */
export function longitudDeLaClaveEnConjunto(preguntas: unknown[]): { n: number; masLarga: number; esperadoPorAzar: number } {
  let n = 0
  let masLarga = 0
  let azar = 0
  for (const p of preguntas) {
    const l = leer(p)
    if (!l || l.tipo !== 'multiple_choice') continue
    const k = indiceDeClave(l)
    if (k === null || l.opciones.length < 2) continue
    n++
    const largos = l.opciones.map((o) => o.trim().length)
    if (largos[k] === Math.max(...largos) && largos.filter((x) => x === largos[k]).length === 1) masLarga++
    azar += 1 / l.opciones.length
  }
  return { n, masLarga, esperadoPorAzar: azar }
}
