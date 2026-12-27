import { parseNumericAnswer } from '@/lib/numeric-answer'
import type { Question } from '@/lib/types'
import { PISTA } from '@/lib/textos'
import { sinTildesEnMinuscula, sinTildesYEspacios } from '@/lib/texto-comparable'

/**
 * Ronda X · X1 — La pista antes de responder.
 *
 * Una sola regla para el botón y para la ruta: la pista existe en la práctica
 * libre, en la práctica extra de una tarea y en la práctica del día del
 * autodidacta. AS3: también en las tareas (una por pregunta, sin restar nota),
 * si la migración 063 está. Nunca en lo que mide: diagnósticos (del aula o
 * autodidactas), simulacros, tareas con tiempo límite, ni en la vista previa
 * del docente.
 */
export interface ContextoDePista {
  assignmentId?: number | null
  practicaExtraId?: number | null
  practicaDeTarea?: number | null
  previewOnly?: boolean
  devolucion?: 'inmediata' | 'al_final'
  limiteMinutos?: number | null
  autodidacta?: { tipo: 'diagnostico' | 'practica' | 'simulacro' } | null
  /** AS3: el tipo de la tarea del aula (el `tipo` del cuestionario). Un diagnóstico no da pistas. */
  tipo?: 'tarea' | 'diagnostico'
  /** AS3: la 063 corrió (lo dice el servidor al abrir la tarea). Sin ella, en las tareas no hay pista. */
  pistasEnTareas?: boolean
  /** EQC6.2: de quién es la tarea, según el servidor. */
  duenio?: string
}

export function pistaPermitida(contexto: ContextoDePista | null | undefined): boolean {
  if (!contexto) return true
  if (contexto.previewOnly) return false
  if (contexto.assignmentId && (contexto.tipo === 'diagnostico' || contexto.pistasEnTareas !== true)) return false
  if (contexto.devolucion === 'al_final') return false
  if (contexto.limiteMinutos) return false
  if (contexto.autodidacta) return contexto.autodidacta.tipo === 'practica'
  return true
}

export const LARGO_MAXIMO_PISTA = 280

/**
 * Caracteres que no se ven pero rompen las comparaciones (un «sie​te» no se detecta como «siete»): de ancho cero,
 * marcas de dirección, guion blando, joiner, BOM y controles C0 salvo salto de línea y tabulación.
 */
function quitarInvisibles(texto: string): string {
  return texto.replace(/[​-‏­⁠﻿\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
}

/** Sin tildes, en minúsculas y con los espacios juntos: para comparar texto. */
function normalizar(texto: string): string {
  return sinTildesYEspacios(quitarInvisibles(texto))
}

/** Un número con sus separadores, entero: «1.200», «3,5», «1.234,5». */
const NUMERO_ESCRITO = /-?\d+(?:[.,]\d+)*/g

/**
 * Los números de un texto, leídos como los lee la corrección («1.200» es mil doscientos). Lo que no es un solo
 * número («1.2.3») se lee de a pedazos. Los invisibles se sacan antes: «3\u200b6» es 36.
 */
function numerosDe(texto: string): number[] {
  return [...quitarInvisibles(texto).matchAll(NUMERO_ESCRITO)].flatMap(([escrito]) => {
    const n = parseNumericAnswer(escrito)
    if (n !== null) return [n]
    return (escrito.match(/-?\d+(?:[.,]\d+)?/g) ?? []).map((x) => Number(x.replace(',', '.')))
  })
}

/** ¿El texto nombra el número? También tal cual está guardado: una clave 3.141 escrita «3.141» no son miles. */
function nombraElNumero(texto: string, n: number): boolean {
  if (numerosDe(texto).some((x) => Math.abs(x - n) < 1e-9)) return true
  return [...quitarInvisibles(texto).matchAll(NUMERO_ESCRITO)].some((m) => m[0] === String(n))
}

/** Lo que valen las fracciones escritas en un texto («3/4», «\frac{3}{4}»). */
function fraccionesDe(texto: string): number[] {
  const escritas: string[] = quitarInvisibles(texto).match(/-?\\[dt]?frac\s*\{[^{}]*\}\s*\{[^{}]*\}|-?\d+(?:[.,]\d+)*\s*\/\s*\d+(?:[.,]\d+)*/g) ?? []
  return escritas.map(parseNumericAnswer).filter((n): n is number => n !== null)
}

/**
 * Lo que, si aparece en la pista, la regala: el texto de la opción correcta,
 * las respuestas aceptadas, el número de la numérica. Los textos muy cortos
 * (una letra, "sí") no se miran como texto: darían falsos positivos.
 */
function loQueLaRegala(q: Question): { textos: string[]; numeros: number[] } {
  switch (q.type) {
    case 'multiple_choice':
    case 'missing_word':
      return { textos: [q.options[q.correctAnswer] ?? ''], numeros: [] }
    case 'multiple_response':
      return { textos: q.correctAnswers.map((i) => q.options[i] ?? ''), numeros: [] }
    case 'short_answer':
      return { textos: q.acceptedAnswers, numeros: [] }
    case 'numeric':
    case 'calculated':
      return { textos: [], numeros: [q.correctAnswer] }
    default:
      return { textos: [], numeros: [] }
  }
}

const ORDINALES = 'primera|segunda|tercera|cuarta|quinta|ultima|penultima|primer|ultimo'
const SOLO = '(?<![\\p{L}\\d_])'
const FIN = '(?![\\p{L}\\d_])'
const SUSTANTIVO = 'opcion|alternativa|respuesta|inciso|item'
// "opción B", "alternativa 2", "la letra c": la letra o el número tiene que cerrar la frase
// ("una opción a la vez" no cuenta).
const POR_LETRA = new RegExp(
  `${SOLO}(?:(?:${SUSTANTIVO})(?:\\s+(?:numero|letra))?|letra)\\s+(?:[a-e]|[1-5]|uno|dos|tres|cuatro|cinco)${FIN}(?=\\s*(?:[.,;:)?!"»]|$)|\\s+(?:y|o|e|es|seria|parece|no|tampoco)${FIN})`,
  'u',
)
// "la segunda opción", "la opción última", "la de arriba".
const POR_POSICION = new RegExp(
  `${SOLO}(?:(?:${ORDINALES})\\s+(?:${SUSTANTIVO}|de las opciones)|(?:${SUSTANTIVO})\\s+(?:${ORDINALES}))${FIN}`,
  'u',
)

/** ¿La pista señala una opción por su letra o su posición? Sólo en preguntas con opciones. */
function senalaUnaOpcion(texto: string, q: Question): boolean {
  if (!('options' in q) || !Array.isArray(q.options)) return false
  return POR_LETRA.test(texto) || POR_POSICION.test(texto)
}

// ─── Números dichos en palabras ──────────────────────────────────────────────
const UNIDADES = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciseis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte']
const DECENAS: Record<number, string> = { 30: 'treinta', 40: 'cuarenta', 50: 'cincuenta', 60: 'sesenta', 70: 'setenta', 80: 'ochenta', 90: 'noventa' }
const ORDINALES_NUM: Record<number, string[]> = {
  3: ['tercero', 'tercer', 'tercera'],
  4: ['cuarto', 'cuarta'],
  5: ['quinto', 'quinta'],
  6: ['sexto', 'sexta'],
  7: ['septimo', 'septima'],
  8: ['octavo', 'octava'],
  9: ['noveno', 'novena'],
  10: ['decimo', 'decima'],
  11: ['undecimo', 'undecima'],
  12: ['duodecimo', 'duodecima'],
  20: ['vigesimo', 'vigesima'],
  30: ['trigesimo', 'trigesima'],
  100: ['centesimo', 'centesima'],
}

const VEINTIS = ['veintiuno', 'veintidos', 'veintitres', 'veinticuatro', 'veinticinco', 'veintiseis', 'veintisiete', 'veintiocho', 'veintinueve']

/** Cómo se dice un entero de 0 a 100 en palabras (sin tildes). Los 1 y 2 sueltos no se miran: «uno», «dos» son de uso corriente. */
function cardinalesDe(n: number): string[] {
  if (n <= 20) return n === 0 || n >= 3 ? [UNIDADES[n]] : []
  if (n === 100) return ['cien', 'ciento']
  if (n < 30) return [VEINTIS[n - 21]]
  const dec = Math.floor(n / 10) * 10
  const resto = n - dec
  return resto === 0 ? [DECENAS[dec]] : [DECENAS[dec] + ' y ' + UNIDADES[resto]]
}

/** Palabras que, en una pista, dicen el número `n` (cardinal u ordinal). Los 1 y 2 no se miran: «uno», «dos», «primer», «segundo» son de uso corriente. */
export function palabrasDelNumero(n: number): string[] {
  if (!Number.isInteger(n) || n < 0 || n > 100) return []
  return [...cardinalesDe(n), ...(ORDINALES_NUM[n] ?? [])]
}

function dichoEnPalabras(texto: string, n: number, enunciado: string): boolean {
  return palabrasDelNumero(n).some((palabra) => {
    const re = new RegExp(`${SOLO}${palabra}${FIN}`, 'u')
    // Lo que el enunciado ya dice no se regala.
    return re.test(texto) && !re.test(normalizar(enunciado))
  })
}

/** El número ya está en el enunciado (en cifras): decirlo en palabras no regala nada. */
function yaEstaEnElEnunciado(n: number, enunciado: string): boolean {
  return nombraElNumero(enunciado, n)
}

// ─── «Se llama igual que…» ───────────────────────────────────────────────────
const POR_PARECIDO = /(?<![\p{L}\d_])(?:se llama(?:n)? (?:igual|como)|(?:el |al )?mismo nombre|igual nombre|coincide(?:n)? con|comparte(?:n)? (?:el )?nombre|suena(?:n)? igual|se escribe(?:n)? igual)(?![\p{L}\d_])/u

function palabrasLargas(texto: string): Set<string> {
  return new Set(normalizar(texto).match(/[\p{L}]{4,}/gu) ?? [])
}

/** La pista dice «coincide con» y ninguna de las otras formas de «se llama igual». */
const SOLO_COINCIDE = /^(?!.*(?:se llama(?:n)? (?:igual|como)|mismo nombre|igual nombre|comparte(?:n)? (?:el )?nombre|suena(?:n)? igual|se escribe(?:n)? igual)).*coincide(?:n)? con/u

const HABLA_DE_LAS_OPCIONES = /(?<![\p{L}\d_])(?:opcion(?:es)?|alternativas?|respuestas?|incisos?)(?![\p{L}\d_])/u

/**
 * ¿Dice «se llama igual / coincide con…» señalando la opción correcta por su parecido con el enunciado?
 * Hacen falta las tres cosas: (1) la frase, (2) que la pista hable de las opciones o de la respuesta (si no,
 * «coincide con el dato» o «se escribe igual en inglés» son otra cosa) y (3) que la CORRECTA repita una palabra
 * del enunciado: si sólo un distractor se parece, la pista no la señala.
 */
function senalaPorParecido(texto: string, q: Question): boolean {
  if (!('options' in q) || !Array.isArray(q.options)) return false
  if (!POR_PARECIDO.test(texto) || !HABLA_DE_LAS_OPCIONES.test(texto)) return false
  const delEnunciado = palabrasLargas(q.question)
  const correctas = loQueLaRegala(q).textos.map((t) => palabrasLargas(String(t)))
  if (!correctas.some((ws) => [...ws].some((w) => delEnunciado.has(w)))) return false
  // «se llama igual», «mismo nombre»: señalan por el nombre. «coincide con» solo es demasiado ancho («pensá si
  // coincide con la definición»): hace falta que la pista nombre una palabra concreta de la opción correcta.
  if (!SOLO_COINCIDE.test(texto)) return true
  const deLaPista = palabrasLargas(texto)
  return correctas.some((ws) => [...ws].some((w) => deLaPista.has(w)))
}

// ─── Material de clase que la app no conoce ──────────────────────────────────
const IR_A_BUSCAR = String.raw`(?:revisa|revisen|repasa|repasen|mira|miren|busca|buscalo|consulta|consultalo|fijate|vuelve|volve|relee|leete|abri|usa|usen|recorre|recorda)`
const SOPORTE_DE_CLASE = String.raw`(?:apuntes|carpeta|cuaderno|fotocopias?|afiches?|laminas?|(?:tu|el) manual|(?:tu|el) libro|libro de (?:texto|la materia|clase)|manual de (?:la materia|clase)|material (?:de|del) (?:la )?(?:clase|unidad|curso|estudio|materia)|material que (?:te dieron|nos dieron|vimos|usamos|trabajamos|armamos)|unidad \d+|(?:vimos|vieron|dimos|dieron|anotamos|anotaron|hicimos|hicieron|trabajamos|armamos) en clase|la clase (?:anterior|pasada|de ayer|de hoy))`
const COMO_LO_VISTO = String.raw`(?:lo que (?:vimos|vieron|armamos|armaron|pegamos|pegaron|hicimos|hicieron|trabajamos|trabajaron|dimos|dieron|anotamos|anotaron|escribimos)|(?:la|las|el|los) (?:lista|listas|esquema|esquemas|tabla|tablas|linea de tiempo|lineas de tiempo|cuadro|cuadros|mapa|mapas|dibujo|dibujos|resumen|resumenes) (?:del? (?:cuaderno|carpeta)|pegad[oa]s?|armad[oa]s?)|(?:que|donde) (?:pegamos|pegaron|armamos|armaron|anotamos|anotaron|hicimos|hicieron|vimos|vieron))`
const SOL = String.raw`(?<![\p{L}\d_])`
const FINAL = String.raw`(?![\p{L}\d_])`
const MATERIAL_FANTASMA = [
  // verbo de ir a buscar … soporte de clase, hasta cinco palabras en el medio
  new RegExp(String.raw`${SOL}${IR_A_BUSCAR}${FINAL}(?:\s+\S+){0,5}?\s+${SOPORTE_DE_CLASE}${FINAL}`, 'u'),
  // «lo que vimos», «la lista que pegamos»: se refiere a algo que sólo existe en el aula
  new RegExp(`${SOL}${COMO_LO_VISTO}${FINAL}`, 'u'),
  // «tus apuntes», «en tu cuaderno», «en la carpeta»
  new RegExp(`${SOL}(?:tus apuntes|tu cuaderno|tu carpeta|en (?:el|tu) cuaderno|en la carpeta|en tu manual|en tu libro)${FINAL}`, 'u'),
]

/**
 * ¿La pista manda al alumno a mirar material de clase (apuntes, carpeta, cuaderno, lo que vimos, la unidad N) que
 * la app no conoce? Es invención: se trata como una pista que regala (se descarta y se pide otra). Hace falta un
 * verbo de ir a buscar más un soporte de clase, o una referencia explícita al aula: «la lista de opciones», «el
 * esquema de la oración», «la unidad de medida» no cuentan.
 */
export function mandaAMaterialQueNoExiste(pista: string): boolean {
  const texto = normalizar(pista)
  return MATERIAL_FANTASMA.some((re) => re.test(texto))
}

// ─── Rodeos: la pista arma o describe la respuesta ───────────────────────────
const POR_SI_MISMO = /(?<![\p{L}\d_])(?:por si mism[oa]s?|que al cuadrado)(?![\p{L}\d_])/u
const HABLA_DE_RAIZ_O_CUADRADO = /(?<![\p{L}\d_])(?:raiz|raices|cuadrad[oa]s?|potencia)(?![\p{L}\d_])/u
const ORDINAL_DE_POSICION =
  /(?<![\p{L}\d_])(?:tercer[oa]?|cuart[oa]|quint[oa]|sext[oa]|septim[oa]|octav[oa]|noven[oa]|decim[oa])\s+(?:\p{L}+\s+)?(?:planeta|elemento|presidente|rey|pais|continente|mes|dia|letra|lugar|puesto|posicion|orbita)(?![\p{L}\d_])/u

/** Un cuadrado perfecto del enunciado cuya raíz es la respuesta, y la pista que dice «por sí mismo» o «raíz». */
function ladeaLaRaiz(texto: string, numeros: number[], q: Question): boolean {
  if (!POR_SI_MISMO.test(texto)) return false
  // Si el enunciado ya habla de raíces o cuadrados, la pista no agrega nada.
  if (HABLA_DE_RAIZ_O_CUADRADO.test(normalizar(q.question))) return false
  const delEnunciado = numerosDe(q.question)
  return numeros.some((r) => Number.isFinite(r) && r > 1 && delEnunciado.some((n) => Math.abs(r * r - n) < 1e-9))
}

/** Prefijo común (sin tildes) de dos palabras. */
function prefijoComun(a: string, b: string): number {
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  return i
}

/**
 * La pista usa una palabra de la misma familia que la respuesta (≥5 letras de prefijo común: «amazónica» ↔ «Amazonas»),
 * salvo que el propio enunciado ya use esa familia.
 */
function mismaFamiliaQueLaRespuesta(texto: string, textos: string[], q: Question): boolean {
  const enunciado = [...palabrasLargas(q.question)].filter((w) => w.length >= 5)
  const deLaPista = [...palabrasLargas(texto)].filter((w) => w.length >= 5)
  for (const t of textos) {
    for (const r of [...palabrasLargas(String(t))].filter((w) => w.length >= 5)) {
      for (const p of deLaPista) {
        if (prefijoComun(p, r) < 5) continue
        if (enunciado.some((e) => prefijoComun(e, r) >= 5)) continue
        return true
      }
    }
  }
  return false
}

/** ¿La pista dice la respuesta? Se mira antes de mostrarla; si la dice, no se muestra. */
export function pistaRevelaLaRespuesta(pista: string, q: Question): boolean {
  const texto = normalizar(pista)
  if (senalaUnaOpcion(texto, q) || senalaPorParecido(texto, q)) return true
  const { textos, numeros } = loQueLaRegala(q)
  if (mismaFamiliaQueLaRespuesta(texto, textos, q)) return true
  if (textos.length > 0 && ORDINAL_DE_POSICION.test(texto) && !ORDINAL_DE_POSICION.test(normalizar(q.question))) return true
  for (const t of textos) {
    const n = normalizar(String(t))
    // Un número suelto se mira como número (abajo), no como texto.
    const valor = /^-?\d+(?:[.,]\d+)*$/.test(n) ? parseNumericAnswer(n) : null
    if (valor !== null) {
      numeros.push(valor)
      continue
    }
    if (n.length >= 4 && texto.includes(n)) return true
  }
  if (ladeaLaRaiz(texto, numeros, q)) return true
  if (numeros.length > 0) {
    // Una fracción del enunciado repetida en la pista no agrega nada; la del enunciado tampoco cuenta como la
    // clave decimal ya dicha (con «3/4» en el enunciado, decir «0,75» sí regala).
    const delEnunciado = fraccionesDe(q.question)
    const fracciones = fraccionesDe(pista).filter((x) => !delEnunciado.some((y) => Math.abs(x - y) < 1e-9))
    for (const objetivo of numeros) {
      if (!Number.isFinite(objetivo)) continue
      // «siete», «séptimo»: el número dicho en palabras u ordinal también es el número.
      if (!yaEstaEnElEnunciado(objetivo, q.question) && dichoEnPalabras(texto, objetivo, q.question)) return true
      const loDice = nombraElNumero(pista, objetivo) || fracciones.some((x) => Math.abs(x - objetivo) < 1e-9)
      // Un número que ya está en el enunciado no regala nada.
      if (loDice && !yaEstaEnElEnunciado(objetivo, q.question)) return true
    }
  }
  if (q.type === 'true_false' && /(?<![\p{L}\d_])(?:es|son|resulta) (?:verdader|fals)/u.test(texto)) return true
  return false
}

/** La pista limpia: sin markdown pesado, sin emojis y con tope. */
export function limpiarPista(cruda: unknown): string {
  return quitarInvisibles(String(cruda ?? ''))
    .replace(/\*\*/g, '')
    // Sin emojis, aunque el modelo a veces los pone igual.
    // Las banderas son pares de indicadores regionales, que no son pictográficos.
    .replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\u{FE0F}\u{200D}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, LARGO_MAXIMO_PISTA)
}

// ─── AM2 · Pistas de estrategia ──────────────────────────────────────────────
/** Niveles de Bloom que cuentan como puro recuerdo (si la pregunta lo trae). */
const BLOOM_RECUERDO = /^(?:recordar|recuerdo|recordatorio|conocer|conocimiento|remember|recall|knowledge)$/
const BLOOM_SUPERIOR = /^(?:comprender|comprension|aplicar|aplicacion|analizar|analisis|evaluar|evaluacion|crear|creacion|sintesis|understand|apply|analyze|analyse|evaluate|create)$/

/** Enunciados de memoria: quién, cuándo, cómo se llama, cuál es la capital, qué es. */
const SENAL_DE_RECUERDO = /(?<![\p{L}\d_])(?:quien(?:es)?|cuando|donde|en que (?:ano|siglo|fecha|epoca)|como se llama(?:n)?|como se denomina|cual es (?:el|la|los|las) (?:capital|simbolo|nombre|autor|creador|unidad|termino|organela|figura|tipo|rio|ley|principio)|que (?:\p{L}+ ){0,3}?(?:es|son) (?:un|una|el|la|lo)|que significa|se conoce como|se denomina|que (?:parte|organela|figura|tipo|ley|medida|estado|enlace|enzima|gas|rio|criterio|ciudad)|definicion de)(?![\p{L}\d_])/u
/** Enunciados que piden razonar o calcular: no son de puro recuerdo aunque tengan opciones. */
const SENAL_DE_RAZONAR = /(?<![\p{L}\d_])(?:calcula\w*|resolve\w*|cuanto|cuantos|cuantas|por que|explica\w*|justifica\w*|compara\w*|interpreta\w*|deduci\w*|que pasaria|que ocurriria|que sucederia|cual es el resultado|aplicando|segun el texto|a partir de|suponiendo)(?![\p{L}\d_])/u
const HAY_CUENTA = /\d\s*[-+×x*/÷^=]\s*\d|[a-z]\s*[=²³]|\d{3,}/i

const sinTildes = sinTildesEnMinuscula

/**
 * AM2: ¿la pregunta es de puro recuerdo? Ahí la pista no puede dar contenido: enseña a pensar.
 * Primero el nivel de Bloom, si la pregunta lo trae (`bloom`); si no, el tipo y señales del enunciado.
 * Verdadero/falso siempre; opción múltiple y respuesta corta sólo si el enunciado pide un dato de
 * memoria y no pide razonar ni tiene cuentas. Las numéricas y los demás tipos, nunca.
 */
export function esDePuroRecuerdo(q: Question): boolean {
  if (q.type === 'true_false') return true
  if (q.type !== 'multiple_choice' && q.type !== 'short_answer') return false
  // OJO: `Question` todavía NO tiene un campo `bloom` (nada lo genera ni lo guarda). Esta rama queda lista para
  // cuando exista; hoy decide el enunciado. Si se agrega el campo, tipalo en lib/types.ts y quitá el cast.
  const bloom = sinTildes(String((q as { bloom?: unknown }).bloom ?? '')).trim()
  if (BLOOM_RECUERDO.test(bloom)) return true
  if (BLOOM_SUPERIOR.test(bloom)) return false
  const enunciado = sinTildes(q.question)
  if (SENAL_DE_RAZONAR.test(enunciado) || HAY_CUENTA.test(enunciado)) return false
  return SENAL_DE_RECUERDO.test(enunciado)
}

/** Número estable a partir de un texto (para elegir una variante sin azar). */
function hashEstable(texto: string): number {
  let h = 0
  for (let i = 0; i < texto.length; i++) h = (h * 31 + texto.charCodeAt(i)) >>> 0
  return h
}

/** Las variantes de estrategia de un tipo de pregunta. */
function variantesDeEstrategia(q: Question): readonly string[] {
  switch (q.type) {
    case 'true_false':
      return PISTA.estrategia.true_false
    case 'multiple_choice':
      return PISTA.estrategia.multiple_choice
    case 'numeric':
    case 'calculated':
      return PISTA.estrategia.numeric
    case 'short_answer':
      return PISTA.estrategia.short_answer
    default:
      return PISTA.estrategia.otros
  }
}

/**
 * AM2: la pista de estrategia determinística (sin IA), según el tipo de pregunta. Con varias variantes por
 * tipo, la elige el id de la pregunta (o su enunciado si no tiene): la misma pregunta siempre da la misma pista,
 * y preguntas distintas no repiten siempre lo mismo.
 */
export function pistaDeEstrategia(q: Question): string {
  const variantes = variantesDeEstrategia(q)
  return variantes[hashEstable(q.id || q.question) % variantes.length]
}

