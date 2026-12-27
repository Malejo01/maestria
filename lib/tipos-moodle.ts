import { ensayoValido } from '@/lib/ensayo'
import { partirFormulas } from '@/lib/partir-formulas'
import type { Answer, GapsQuestion, MatchingQuestion, MissingWordQuestion, MultipleResponseQuestion, OrderingQuestion, Question, QuestionType } from '@/lib/types'
import { calculadaValida } from '@/lib/calculada'
import { formatearNumero } from '@/lib/numeros'

/**
 * Ronda T · F2 a F7 — Los tipos de pregunta "como en Moodle", en un solo
 * lugar para lo que no es de un componente: cómo se corrigen, cómo se leen en
 * texto (resultados, historial, buzón, informe) y cómo se guardan.
 *
 * Los tipos de siempre (opción múltiple, verdadero o falso, numérica,
 * respuesta corta) siguen donde estaban; estos se suman acá para que cada
 * tipo nuevo toque este archivo, su componente de respuesta y la exportación.
 */
// W5: el ensayo va con estos ("Más tipos", sólo el docente) aunque Moodle lo tenga desde siempre.
export const TIPOS_MOODLE = ['multiple_response', 'matching', 'ordering', 'gapselect', 'ddwtos', 'missing_word', 'calculated', 'essay'] as const satisfies readonly QuestionType[]
export type TipoMoodle = (typeof TIPOS_MOODLE)[number]

export function esTipoMoodle(tipo: unknown): tipo is TipoMoodle {
  return (TIPOS_MOODLE as readonly string[]).includes(String(tipo))
}

/** Para los atajos de teclado: los tipos como en Moodle no tienen atajos propios. */
export function tipoParaAtajos(tipo: QuestionType): 'multiple_choice' | 'true_false' | 'numeric' | 'short_answer' {
  return esTipoMoodle(tipo) ? 'short_answer' : (tipo as 'multiple_choice' | 'true_false' | 'numeric' | 'short_answer')
}

export const ETIQUETA_DE_TIPO: Record<QuestionType, string> = {
  multiple_choice: 'Opción múltiple',
  true_false: 'Verdadero o falso',
  numeric: 'Numérica',
  short_answer: 'Respuesta corta',
  multiple_response: 'Varias correctas',
  matching: 'Emparejamiento',
  ordering: 'Ordenamiento',
  gapselect: 'Seleccionar la palabra',
  ddwtos: 'Arrastrar al texto',
  missing_word: 'Palabra faltante',
  calculated: 'Calculada',
  essay: 'Respuesta larga',
}

const letra = (i: number) => String.fromCharCode(65 + i)
/** Las piezas de una lista con su separador entre medio: juntas son el texto; sueltas se dibuja cada una. */
const separadas = (piezas: readonly string[][], separador: string) => piezas.flatMap((p, i) => (i ? [separador, ...p] : p))

const opcionesEnPartes = (opciones: readonly string[], indices: readonly number[]) =>
  indices.length ? separadas([...indices].sort((a, b) => a - b).map((i) => [`${letra(i)}) `, opciones[i] ?? '']), ' · ') : ['—']

const opcionesEnTexto = (opciones: readonly string[], indices: readonly number[]) => opcionesEnPartes(opciones, indices).join('')

// ─── F2 · Varias correctas ──────────────────────────────────────────────────

/** Todo o nada: vale si marcó exactamente las correctas (ni una más, ni una menos). */
export function corregirVariasCorrectas(correctas: readonly number[], elegidas: readonly number[]): boolean {
  const a = new Set(correctas)
  const b = new Set(elegidas)
  return a.size === b.size && [...a].every((i) => b.has(i))
}

/**
 * Una pregunta de varias correctas que sirve: al menos tres opciones, entre
 * dos correctas y una menos que todas, índices válidos y sin repetir.
 */
export function variasCorrectasValida(q: Pick<MultipleResponseQuestion, 'options' | 'correctAnswers'>): boolean {
  const n = q.options.length
  const correctas = new Set(q.correctAnswers)
  return (
    n >= 3 &&
    q.options.every((o) => typeof o === 'string' && o.trim().length > 0) &&
    correctas.size === q.correctAnswers.length &&
    correctas.size >= 2 &&
    correctas.size < n &&
    [...correctas].every((i) => Number.isInteger(i) && i >= 0 && i < n)
  )
}

/**
 * Las fracciones de Moodle para varias correctas: cada correcta vale 100/k y
 * cada incorrecta −100/(n−k), redondeadas a las que Moodle acepta (las
 * correctas suman 100). Con 2, 3, 4 o 5 correctas: 50, 33.33333, 25, 20.
 */
export function fraccionesVariasCorrectas(cantidad: number, correctas: readonly number[]): number[] {
  const k = Math.max(1, correctas.length)
  const malas = Math.max(1, cantidad - k)
  const redondear = (v: number) => Math.round(v * 1e5) / 1e5
  const positivo = redondear(100 / k)
  const negativo = -redondear(100 / malas)
  const set = new Set(correctas)
  return Array.from({ length: cantidad }, (_, i) => (set.has(i) ? positivo : negativo))
}

// ─── F3 · Emparejamiento ────────────────────────────────────────────────────

const normal = (t: string | null | undefined) => (t ?? '').replace(/\s+/g, ' ').trim()

/** Todo o nada: cada elemento de la izquierda con su pareja. */
export function corregirEmparejamiento(pares: readonly { right: string }[], elegidas: readonly (string | null)[]): boolean {
  return pares.length > 0 && pares.every((p, i) => normal(elegidas[i]) === normal(p.right))
}

/** Las respuestas que se ofrecen: las de los pares (sin repetir) y los distractores. */
export function respuestasDelEmparejamiento(q: Pick<MatchingQuestion, 'pairs' | 'distractors'>): string[] {
  return [...new Set([...q.pairs.map((p) => normal(p.right)), ...(q.distractors ?? []).map(normal)].filter(Boolean))]
}

/**
 * Un emparejamiento que sirve: de 3 a 8 pares con los dos lados escritos, sin
 * repetir la izquierda ni la derecha (dos izquierdas con la misma respuesta
 * no se pueden distinguir), y los distractores distintos de las respuestas.
 * Moodle además exige al menos tres respuestas.
 */
export function emparejamientoValido(q: Pick<MatchingQuestion, 'pairs' | 'distractors'>): boolean {
  if (!Array.isArray(q.pairs) || q.pairs.length < 3 || q.pairs.length > 8) return false
  if (!q.pairs.every((p) => normal(p?.left) && normal(p?.right))) return false
  const izq = new Set(q.pairs.map((p) => normal(p.left).toLowerCase()))
  const der = new Set(q.pairs.map((p) => normal(p.right).toLowerCase()))
  if (izq.size !== q.pairs.length || der.size !== q.pairs.length) return false
  return (q.distractors ?? []).every((d) => normal(d) && !der.has(normal(d).toLowerCase()))
}

/**
 * Un orden barajado y fijo para una pregunta (el mismo en cada render y en
 * cada recarga): se siembra con su id.
 */
export function barajarFijo<T>(items: readonly T[], semilla: string): T[] {
  let h = 2166136261
  for (const c of semilla) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  const salida = [...items]
  for (let i = salida.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0
    const j = h % (i + 1)
    ;[salida[i], salida[j]] = [salida[j], salida[i]]
  }
  return salida
}

// ─── F4 · Ordenamiento ──────────────────────────────────────────────────────

/** Todo o nada: el orden exacto. */
export function corregirOrden(orden: readonly number[]): boolean {
  return orden.length > 0 && orden.every((indice, lugar) => indice === lugar)
}

/** Mueve el elemento del lugar `lugar` un lugar para arriba (−1) o para abajo (+1). */
export function moverEnOrden(orden: readonly number[], lugar: number, paso: -1 | 1): number[] {
  const destino = lugar + paso
  if (destino < 0 || destino >= orden.length) return [...orden]
  const nuevo = [...orden]
  ;[nuevo[lugar], nuevo[destino]] = [nuevo[destino], nuevo[lugar]]
  return nuevo
}

/** El orden con que arranca: barajado siempre igual para la pregunta, y nunca ya ordenado. */
export function ordenInicial(q: Pick<OrderingQuestion, 'id' | 'items'>): number[] {
  const indices = q.items.map((_, i) => i)
  const barajado = barajarFijo(indices, q.id)
  return corregirOrden(barajado) && barajado.length > 1 ? [...barajado.slice(1), barajado[0]] : barajado
}

/** Un ordenamiento que sirve: de 3 a 8 elementos escritos y distintos. */
export function ordenamientoValido(q: Pick<OrderingQuestion, 'items'>): boolean {
  if (!Array.isArray(q.items) || q.items.length < 3 || q.items.length > 8) return false
  const textos = q.items.map((t) => normal(t).toLowerCase())
  return textos.every(Boolean) && new Set(textos).size === textos.length
}

// ─── F5 · Huecos (seleccionar / arrastrar) ──────────────────────────────────

export type ParteDelTexto = { tipo: 'texto'; texto: string } | { tipo: 'hueco'; hueco: number }

/** El texto partido en lo que se lee y los huecos [[n]]. */
export function partesDelTexto(texto: string): ParteDelTexto[] {
  const partes: ParteDelTexto[] = []
  let desde = 0
  for (const m of texto.matchAll(/\[\[(\d+)\]\]/g)) {
    if (m.index! > desde) partes.push({ tipo: 'texto', texto: texto.slice(desde, m.index) })
    partes.push({ tipo: 'hueco', hueco: Number(m[1]) })
    desde = m.index! + m[0].length
  }
  if (desde < texto.length) partes.push({ tipo: 'texto', texto: texto.slice(desde) })
  return partes
}

export const cantidadDeHuecos = (texto: string) => partesDelTexto(texto).filter((p) => p.tipo === 'hueco').length

/** Todo o nada: en cada hueco i, la palabra i. */
export function corregirHuecos(elegidas: readonly (number | null)[], huecos: number): boolean {
  return huecos > 0 && elegidas.length >= huecos && Array.from({ length: huecos }, (_, i) => elegidas[i] === i).every(Boolean)
}

/**
 * Unos huecos que sirven: de 3 a 6, numerados 1..k y cada uno una sola vez,
 * con una palabra para cada uno, más 0 a 4 distractores, todas escritas y
 * distintas (si no, no se sabe cuál es cuál).
 */
export function huecosValidos(q: Pick<GapsQuestion, 'text' | 'choices'>): boolean {
  if (typeof q.text !== 'string' || !Array.isArray(q.choices)) return false
  const numeros = partesDelTexto(q.text).flatMap((p) => (p.tipo === 'hueco' ? [p.hueco] : []))
  const k = numeros.length
  if (k < 3 || k > 6) return false
  if ([...numeros].sort((a, b) => a - b).some((n, i) => n !== i + 1)) return false
  if (q.choices.length < k || q.choices.length > k + 4) return false
  const palabras = q.choices.map((c) => normal(c).toLowerCase())
  return palabras.every(Boolean) && new Set(palabras).size === palabras.length
}

/** El texto con lo de cada hueco entre corchetes (o "___" si está vacío). */
function llenoEnPartes(texto: string, choices: readonly string[], puestas: readonly (number | null)[]): string[] {
  // Un hueco adentro de una fórmula (`$2+3=[[1]]$`) no se separa: el trozo entero va junto. «$[[1]] y $[[2]]» es plata.
  const pedazos = partirFormulas(texto)
  const juntas: string[] = []
  let suelto = ''
  pedazos.forEach((p, i) => {
    const conHueco =
      p.formula && /\[\[\d+\]\]/.test(p.texto) && !/^\$\$?\s|\s\$\$?$/.test(p.texto) && !(pedazos[i + 1]?.texto ?? '').startsWith('[[')
    const lleno = conHueco ? huecosSueltos(p.texto, choices, puestas).join('') : ''
    // Con un «$» en la palabra puesta, juntarlas la rompería igual.
    if (conHueco && !choices.some((c) => c.includes('$'))) {
      juntas.push(...huecosSueltos(suelto, choices, puestas), lleno)
      suelto = ''
    } else suelto += p.texto
  })
  return [...juntas, ...huecosSueltos(suelto, choices, puestas)]
}

function huecosSueltos(texto: string, choices: readonly string[], puestas: readonly (number | null)[]): string[] {
  return partesDelTexto(texto).flatMap((p) => {
    if (p.tipo === 'texto') return [p.texto]
    const v = puestas[p.hueco - 1]
    return ['[', (v === null || v === undefined ? undefined : choices[v]) ?? '___', ']']
  })
}

const textoLleno = (texto: string, choices: readonly string[], puestas: readonly (number | null)[]) => llenoEnPartes(texto, choices, puestas).join('')

// ─── F6 · La palabra faltante ───────────────────────────────────────────────

/** Una palabra faltante que sirve: un solo hueco [[1]], de 3 a 5 opciones escritas y distintas, la correcta entre ellas. */
export function palabraFaltanteValida(q: Pick<MissingWordQuestion, 'text' | 'options' | 'correctAnswer'>): boolean {
  if (typeof q.text !== 'string' || !Array.isArray(q.options)) return false
  const huecos = partesDelTexto(q.text).filter((p) => p.tipo === 'hueco')
  if (huecos.length !== 1 || huecos[0].tipo !== 'hueco' || huecos[0].hueco !== 1) return false
  if (q.options.length < 3 || q.options.length > 5) return false
  const opciones = q.options.map((o) => normal(o).toLowerCase())
  if (!opciones.every(Boolean) || new Set(opciones).size !== opciones.length) return false
  return Number.isInteger(q.correctAnswer) && q.correctAnswer >= 0 && q.correctAnswer < q.options.length
}

// ─── En texto ───────────────────────────────────────────────────────────────

/** La respuesta correcta de una pregunta de tipo Moodle, en texto. null si no es de estos tipos. */
export function correctaEnTexto(q: Question): string | null {
  switch (q.type) {
    case 'multiple_response':
      return opcionesEnTexto(q.options, q.correctAnswers)
    case 'matching':
      return q.pairs.map((p) => `${p.left} → ${p.right}`).join(' · ')
    case 'ordering':
      return q.items.map((t, i) => `${i + 1}. ${t}`).join(' · ')
    case 'gapselect':
    case 'ddwtos':
      return textoLleno(q.text, q.choices, q.choices.map((_, i) => i))
    case 'missing_word':
      return textoLleno(q.text, q.options, [q.correctAnswer])
    case 'calculated':
      return formatearNumero(q.correctAnswer)
    case 'essay':
      // W5: no hay una correcta: lo que se corrige es la rúbrica.
      return `Se corrige con la rúbrica: ${q.rubrica.map((c) => c.criterio).join(' · ')}`
    default:
      return null
  }
}

/** Lo que respondió (o lo correcto), por piezas (`respuestaEnTexto` las junta). null si no es de estos tipos. */
export function respuestaEnPartes(a: Answer, cual: 'selected' | 'correct'): string[] | null {
  switch (a.type) {
    case 'multiple_response':
      return opcionesEnPartes(a.options, cual === 'selected' ? a.selectedAnswers : a.correctAnswers)
    case 'matching':
      return separadas(a.pairs.map((p, i) => [p.left, ' → ', cual === 'selected' ? (a.selectedRights[i] ?? '—') : p.right]), ' · ')
    case 'ordering':
      return separadas((cual === 'selected' ? a.selectedOrder.map((i) => a.items[i] ?? '—') : a.items).map((t, i) => [`${i + 1}. `, t]), ' · ')
    case 'gapselect':
    case 'ddwtos':
      return llenoEnPartes(a.text, a.choices, cual === 'selected' ? a.selectedChoices : a.choices.map((_, i) => i))
    case 'missing_word':
      return llenoEnPartes(a.text, a.options, [cual === 'selected' ? a.selectedAnswer : a.correctAnswer])
    case 'calculated':
      return [cual === 'selected' ? (a.selectedText?.trim() || formatearNumero(a.selectedValue)) : formatearNumero(a.correctAnswer)]
    case 'essay':
      return [cual === 'selected' ? a.selectedText : `Se corrige con la rúbrica: ${a.rubrica.map((c) => c.criterio).join(' · ')}`]
    default:
      return null
  }
}

/** Lo que respondió (o lo correcto), en texto, para una respuesta de tipo Moodle. null si no es de estos tipos. */
export function respuestaEnTexto(a: Answer, cual: 'selected' | 'correct'): string | null {
  return respuestaEnPartes(a, cual)?.join('') ?? null
}

// ─── Al guardar ─────────────────────────────────────────────────────────────

/**
 * El `answer_payload` de una respuesta de tipo Moodle. Lleva todo lo del tipo
 * y, además, `selectedText` y `acceptedAnswers` en texto: así cualquier lector
 * que todavía no conoce el tipo (o una base sin la migración 042, donde la
 * fila se guarda como `short_answer`) muestra "Tu respuesta / Correcta" igual.
 */
export function payloadDeRespuesta(a: Answer): Record<string, unknown> | null {
  if (!esTipoMoodle(a.type)) return null
  const texto = { selectedText: respuestaEnTexto(a, 'selected') ?? '', acceptedAnswers: [respuestaEnTexto(a, 'correct') ?? ''] }
  switch (a.type) {
    case 'multiple_response':
      return { tipo: a.type, options: a.options, selectedAnswers: a.selectedAnswers, correctAnswers: a.correctAnswers, ...texto }
    case 'matching':
      return { tipo: a.type, pairs: a.pairs, selectedRights: a.selectedRights, ...texto }
    case 'ordering':
      return { tipo: a.type, items: a.items, selectedOrder: a.selectedOrder, ...texto }
    case 'gapselect':
    case 'ddwtos':
      return { tipo: a.type, text: a.text, choices: a.choices, selectedChoices: a.selectedChoices, ...texto }
    case 'missing_word':
      return { tipo: a.type, text: a.text, options: a.options, selectedAnswer: a.selectedAnswer, correctAnswer: a.correctAnswer, ...texto }
    case 'calculated':
      return {
        tipo: a.type,
        formula: a.formula,
        valores: a.valores,
        correctAnswer: a.correctAnswer,
        tolerance: a.tolerance,
        selectedValue: Number.isFinite(a.selectedValue) ? a.selectedValue : null,
        ...texto,
      }
    case 'essay':
      // W5: queda pendiente del docente; la corrección se suma acá al confirmarla.
      return { tipo: a.type, rubrica: a.rubrica, estadoDeCorreccion: 'pendiente', ...texto }
  }
  return null
}

/**
 * Lee una fila guardada de tipo Moodle (con `question_type` del tipo, o como
 * `short_answer` con `payload.tipo`, la válvula). null si no lo es.
 */
export function respuestaGuardadaEnTexto(
  questionType: string,
  payload: Record<string, unknown> | null | undefined,
): { elegido: string; correcto: string; tipo: TipoMoodle } | null {
  const tipo = esTipoMoodle(questionType) ? questionType : esTipoMoodle(payload?.tipo) ? (payload?.tipo as TipoMoodle) : null
  if (!tipo || !payload) return null
  const accepted = Array.isArray(payload.acceptedAnswers) ? payload.acceptedAnswers.map(String) : []
  return { tipo, elegido: String(payload.selectedText ?? '—'), correcto: accepted.join(' / ') || '—' }
}

/**
 * Al generar: una pregunta de tipo Moodle que no sirve (por ejemplo, "varias
 * correctas" con una sola correcta) se descarta y el bucle pide otra. null si
 * está bien o no es de estos tipos.
 */
export function problemaDeTipoMoodle(q: Record<string, unknown>): string | null {
  switch (q.type) {
    case 'multiple_response':
      return Array.isArray(q.options) && Array.isArray(q.correctAnswers) && variasCorrectasValida(q as unknown as MultipleResponseQuestion)
        ? null
        : 'varias correctas sin entre 2 y n-1 correctas'
    case 'matching':
      return emparejamientoValido(q as unknown as MatchingQuestion) ? null : 'emparejamiento sin 3 a 8 pares distintos'
    case 'ordering':
      return ordenamientoValido(q as unknown as OrderingQuestion) ? null : 'ordenamiento sin 3 a 8 elementos distintos'
    case 'gapselect':
    case 'ddwtos':
      return huecosValidos(q as unknown as GapsQuestion) ? null : 'huecos sin 3 a 6 numerados con su palabra'
    case 'missing_word':
      return palabraFaltanteValida(q as unknown as MissingWordQuestion) ? null : 'palabra faltante sin un hueco y 3 a 5 opciones'
    case 'calculated':
      return calculadaValida(q as Parameters<typeof calculadaValida>[0]) ? null : 'calculada con comodines o fórmula que no cierran'
    case 'essay':
      return ensayoValido(q) ? null : 'ensayo sin consigna o sin 3 a 5 criterios'
    default:
      return null
  }
}
