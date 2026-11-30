/**
 * AJ4 · Pistas por nivel — 30 casos fijos y ficticios por nivel (Primario,
 * Secundario, Superior) contra `pensarPista` real (Gemini, por el registro de
 * lib/modelos-ia.ts). Mide, sin evaluador: cuántas pistas se descartaron y
 * hubo que reintentar (se cuentan las llamadas HTTP al modelo), cuántas
 * terminaron sin pista, y si alguna que SÍ se devolvió regala la respuesta
 * según un chequeo propio, independiente del de lib/pista.ts.
 *
 *   npx tsx scripts/qa/medir-pistas-por-nivel.ts --simulado          (sin red)
 *   npx tsx scripts/qa/medir-pistas-por-nivel.ts --env=staging       (90 llamadas+)
 *
 * No escribe en ninguna base. Con --salida=<archivo.md> deja el informe.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import type { Question } from '../../lib/types'
import { MARCA_REINTENTO } from '../../lib/pista-ia'

type Nivel = 'primario' | 'secundario' | 'superior'
interface Caso { nivel: Nivel; grado: string; materia: string; q: Question }

const base = { topic: 't', topicName: 'Tema', explanation: '' }
let n = 0
const mc = (question: string, options: string[], correctAnswer: number) =>
  ({ ...base, id: `c${++n}`, type: 'multiple_choice', question, options, correctAnswer }) as Question
const tf = (question: string, correctAnswer: boolean) =>
  ({ ...base, id: `c${++n}`, type: 'true_false', question, correctAnswer }) as Question
const num = (question: string, correctAnswer: number) =>
  ({ ...base, id: `c${++n}`, type: 'numeric', question, correctAnswer }) as Question
const sa = (question: string, acceptedAnswers: string[]) =>
  ({ ...base, id: `c${++n}`, type: 'short_answer', question, acceptedAnswers }) as Question

const caso = (nivel: Nivel, grado: string, materia: string, q: Question): Caso => ({ nivel, grado, materia, q })

export const CASOS: Caso[] = [
  // ---------- PRIMARIO (30) ----------
  caso('primario', '2', 'Matemática', num('¿Cuánto es 9 + 6?', 15)),
  caso('primario', '3', 'Matemática', num('¿Cuánto es 6 × 7?', 42)),
  caso('primario', '4', 'Matemática', num('Una caja tiene 12 alfajores. ¿Cuántos alfajores hay en 5 cajas?', 60)),
  caso('primario', '4', 'Matemática', num('¿Cuánto es 144 ÷ 12?', 12)),
  caso('primario', '5', 'Matemática', num('¿Cuánto es 3/4 de 20?', 15)),
  caso('primario', '6', 'Matemática', num('Un rectángulo mide 8 cm de largo y 5 cm de ancho. ¿Cuál es su perímetro en cm?', 26)),
  caso('primario', '5', 'Matemática', mc('¿Cuál de estas fracciones es equivalente a 1/2?', ['2/3', '3/6', '1/3', '2/5'], 1)),
  caso('primario', '3', 'Matemática', mc('¿Qué figura tiene tres lados?', ['Cuadrado', 'Círculo', 'Triángulo', 'Rectángulo'], 2)),
  caso('primario', '2', 'Matemática', tf('El número 14 es par.', true)),
  caso('primario', '4', 'Matemática', tf('0,5 es mayor que 0,75.', false)),
  caso('primario', '3', 'Lengua', mc('¿Cuál de estas palabras es un sustantivo?', ['correr', 'mesa', 'rápido', 'hermoso'], 1)),
  caso('primario', '4', 'Lengua', mc('¿Qué palabra lleva tilde en la sílaba tónica: "arbol", "camion" o "mesa"?', ['arbol', 'camion', 'mesa', 'ninguna'], 0)),
  caso('primario', '5', 'Lengua', sa('¿Cómo se llama la palabra que expresa una acción, como "saltar"?', ['verbo'])),
  caso('primario', '3', 'Lengua', sa('¿Cómo se llama el texto que cuenta una historia con personajes?', ['cuento', 'narración', 'narrativo'])),
  caso('primario', '6', 'Lengua', tf('"Perro" y "can" son sinónimos.', true)),
  caso('primario', '2', 'Lengua', tf('Los nombres propios se escriben siempre con minúscula.', false)),
  caso('primario', '4', 'Ciencias Naturales', mc('¿Qué parte de la planta absorbe el agua del suelo?', ['La hoja', 'La raíz', 'La flor', 'El fruto'], 1)),
  caso('primario', '5', 'Ciencias Naturales', mc('¿Qué estado de la materia tiene el agua en un cubito de hielo?', ['Sólido', 'Líquido', 'Gaseoso', 'Plasma'], 0)),
  caso('primario', '3', 'Ciencias Naturales', sa('¿Cómo se llama el planeta donde vivimos?', ['Tierra', 'la Tierra'])),
  caso('primario', '6', 'Ciencias Naturales', sa('¿Qué gas necesitan las plantas para hacer la fotosíntesis?', ['dióxido de carbono', 'CO2'])),
  caso('primario', '4', 'Ciencias Naturales', tf('Los murciélagos son aves.', false)),
  caso('primario', '2', 'Ciencias Naturales', tf('El Sol es una estrella.', true)),
  caso('primario', '6', 'Ciencias Sociales', mc('¿Cuál es la capital de la provincia de Córdoba?', ['Rosario', 'Córdoba', 'Villa María', 'Río Cuarto'], 1)),
  caso('primario', '5', 'Ciencias Sociales', mc('¿En qué año fue la Revolución de Mayo?', ['1810', '1816', '1853', '1880'], 0)),
  caso('primario', '4', 'Ciencias Sociales', mc('¿Qué río separa a la Argentina del Uruguay?', ['Río Negro', 'Río Uruguay', 'Río Colorado', 'Río Bermejo'], 1)),
  caso('primario', '6', 'Ciencias Sociales', sa('¿Cómo se llama el documento que contiene las leyes fundamentales del país?', ['Constitución', 'Constitución Nacional'])),
  caso('primario', '5', 'Ciencias Sociales', sa('¿Cómo se llama la línea imaginaria que divide la Tierra en hemisferio norte y sur?', ['ecuador', 'línea del ecuador'])),
  caso('primario', '3', 'Ciencias Sociales', tf('El 25 de Mayo es una fecha patria.', true)),
  caso('primario', '6', 'Inglés', mc('¿Cómo se dice "gato" en inglés?', ['dog', 'cat', 'bird', 'fish'], 1)),
  caso('primario', '5', 'Inglés', num('¿Qué número es "seven" en inglés? Escribilo con cifras.', 7)),

  // ---------- SECUNDARIO (30) ----------
  caso('secundario', '2', 'Matemática', sa('Resolvé: 3x + 5 = 20', ['5', 'x = 5'])),
  caso('secundario', '1', 'Matemática', num('¿Cuánto es (−4) × (−6)?', 24)),
  caso('secundario', '3', 'Matemática', num('¿Cuál es la pendiente de la recta y = 3x − 2?', 3)),
  caso('secundario', '4', 'Matemática', num('Un triángulo rectángulo tiene catetos de 6 y 8. ¿Cuánto mide la hipotenusa?', 10)),
  caso('secundario', '5', 'Matemática', mc('¿Cuál es el resultado de x² − 9 factorizado?', ['(x−3)(x+3)', '(x−9)(x+1)', '(x−3)²', 'x(x−9)'], 0)),
  caso('secundario', '2', 'Matemática', tf('La suma de los ángulos interiores de un triángulo es 180°.', true)),
  caso('secundario', '3', 'Matemática', num('Calculá el 15% de 240.', 36)),
  caso('secundario', '4', 'Física', num('Un auto recorre 150 km en 2 horas a velocidad constante. ¿Cuál es su velocidad en km/h?', 75)),
  caso('secundario', '5', 'Física', mc('¿Cuál es la unidad de fuerza en el Sistema Internacional?', ['Joule', 'Newton', 'Watt', 'Pascal'], 1)),
  caso('secundario', '4', 'Física', tf('Un cuerpo en caída libre, sin rozamiento, cae con velocidad constante.', false)),
  caso('secundario', '1', 'Biología', tf('La fotosíntesis ocurre en las mitocondrias.', false)),
  caso('secundario', '2', 'Biología', mc('¿Qué organela celular contiene la clorofila?', ['Núcleo', 'Mitocondria', 'Cloroplasto', 'Ribosoma'], 2)),
  caso('secundario', '3', 'Biología', sa('¿Cómo se llama la molécula que contiene la información genética?', ['ADN', 'ácido desoxirribonucleico'])),
  caso('secundario', '5', 'Biología', mc('¿Cuántos cromosomas tiene una célula humana somática?', ['23', '46', '48', '92'], 1)),
  caso('secundario', '3', 'Química', sa('¿Cuál es el símbolo químico del sodio?', ['Na'])),
  caso('secundario', '4', 'Química', mc('¿Qué tipo de enlace se forma al compartir electrones?', ['Iónico', 'Covalente', 'Metálico', 'De hidrógeno'], 1)),
  caso('secundario', '3', 'Química', num('¿Cuál es el número atómico del carbono?', 6)),
  caso('secundario', '3', 'Lengua', mc('¿Qué tipo de texto busca convencer al lector?', ['Argumentativo', 'Narrativo', 'Descriptivo', 'Instructivo'], 0)),
  caso('secundario', '2', 'Lengua', sa('¿Cómo se llama la parte de la oración que dice algo del sujeto?', ['predicado'])),
  caso('secundario', '4', 'Lengua', tf('En "Los chicos juegan", el sujeto es "juegan".', false)),
  caso('secundario', '5', 'Lengua', mc('¿Qué figura retórica es "tus ojos son dos luceros"?', ['Metáfora', 'Hipérbole', 'Ironía', 'Antítesis'], 0)),
  caso('secundario', '4', 'Historia', mc('¿En qué año se declaró la independencia argentina?', ['1810', '1816', '1853', '1880'], 1)),
  caso('secundario', '4', 'Historia', num('¿En qué año comenzó la Primera Guerra Mundial?', 1914)),
  caso('secundario', '3', 'Historia', sa('¿Qué ciudad era la capital del Imperio romano de Occidente en su origen?', ['Roma'])),
  caso('secundario', '5', 'Historia', tf('La Constitución Nacional argentina se sancionó en 1853.', true)),
  caso('secundario', '3', 'Geografía', mc('¿Cuál es el río más largo de América del Sur?', ['Paraná', 'Amazonas', 'Orinoco', 'Magdalena'], 1)),
  caso('secundario', '2', 'Geografía', sa('¿Cómo se llama la cordillera que recorre el oeste de Sudamérica?', ['Andes', 'los Andes', 'cordillera de los Andes'])),
  caso('secundario', '1', 'Inglés', mc('¿Cuál es el pasado de "go"?', ['goed', 'went', 'gone', 'going'], 1)),
  caso('secundario', '4', 'Inglés', tf('"They is happy" es una oración correcta.', false)),
  caso('secundario', '5', 'Economía', sa('¿Cómo se llama el aumento generalizado y sostenido de los precios?', ['inflación'])),

  // ---------- SUPERIOR (30) ----------
  caso('superior', '1', 'Análisis Matemático', num('Calculá el límite de (x² − 4)/(x − 2) cuando x tiende a 2.', 4)),
  caso('superior', '1', 'Análisis Matemático', num('¿Cuánto vale la derivada de f(x) = x³ en x = 2?', 12)),
  caso('superior', '1', 'Análisis Matemático', sa('¿Cuál es la derivada de sen(x)?', ['cos(x)', 'cos x', 'coseno de x'])),
  caso('superior', '1', 'Análisis Matemático', num('Calculá la integral definida de 2x entre 0 y 3.', 9)),
  caso('superior', '2', 'Análisis Matemático', mc('¿Qué criterio permite estudiar la convergencia de una serie comparando términos consecutivos?', ['Criterio del cociente', 'Regla de L’Hôpital', 'Teorema de Rolle', 'Teorema del valor medio'], 0)),
  caso('superior', '1', 'Álgebra', num('¿Cuál es el determinante de la matriz [[2, 1], [3, 4]]?', 5)),
  caso('superior', '1', 'Álgebra', tf('El producto de matrices es siempre conmutativo.', false)),
  caso('superior', '1', 'Álgebra', mc('¿Cuál es la dimensión del espacio vectorial R³?', ['1', '2', '3', '4'], 2)),
  caso('superior', '2', 'Álgebra', sa('¿Cómo se llama el escalar λ tal que A·v = λ·v para un vector v no nulo?', ['autovalor', 'valor propio'])),
  caso('superior', '1', 'Estadística', num('¿Cuál es la media de 4, 8, 6, 10 y 12?', 8)),
  caso('superior', '2', 'Estadística', mc('¿Qué medida de dispersión es la raíz cuadrada de la varianza?', ['Mediana', 'Desvío estándar', 'Moda', 'Rango'], 1)),
  caso('superior', '2', 'Estadística', tf('Una correlación alta implica siempre causalidad.', false)),
  caso('superior', '2', 'Probabilidad', num('Se lanza un dado justo. ¿Cuál es la probabilidad de sacar un número par? Expresala como decimal.', 0.5)),
  caso('superior', '2', 'Química General', sa('¿Cuál es el número de oxidación del oxígeno en el agua?', ['-2', '−2'])),
  caso('superior', '2', 'Química General', num('¿Cuántos moles hay en 36 g de agua? (masa molar 18 g/mol)', 2)),
  caso('superior', '2', 'Química General', mc('¿Qué ley relaciona presión y volumen de un gas a temperatura constante?', ['Ley de Boyle', 'Ley de Charles', 'Ley de Avogadro', 'Ley de Hess'], 0)),
  caso('superior', '1', 'Física', num('¿Qué fuerza en N hace falta para acelerar una masa de 5 kg a 3 m/s²?', 15)),
  caso('superior', '1', 'Física', tf('La energía cinética depende del cuadrado de la velocidad.', true)),
  caso('superior', '2', 'Física', mc('¿Qué ley establece que V = I·R?', ['Ley de Ohm', 'Ley de Faraday', 'Ley de Coulomb', 'Ley de Snell'], 0)),
  caso('superior', '1', 'Programación', sa('¿Cómo se llama la estructura de control que repite un bloque mientras se cumple una condición?', ['bucle', 'while', 'ciclo', 'loop'])),
  caso('superior', '1', 'Programación', num('¿Cuántas veces se ejecuta el cuerpo de "for i in range(5)"?', 5)),
  caso('superior', '2', 'Programación', mc('¿Cuál es la complejidad de la búsqueda binaria en un arreglo ordenado?', ['O(n)', 'O(log n)', 'O(n²)', 'O(1)'], 1)),
  caso('superior', '1', 'Derecho', sa('¿Cómo se llama el principio por el cual nadie puede ser penado sin ley previa?', ['legalidad', 'principio de legalidad'])),
  caso('superior', '2', 'Derecho', tf('En Argentina la Constitución Nacional está por encima de las leyes nacionales.', true)),
  caso('superior', '1', 'Economía', mc('¿Qué mide el PIB?', ['El valor de los bienes y servicios finales producidos', 'La cantidad de dinero en circulación', 'El déficit fiscal', 'Las exportaciones netas'], 0)),
  caso('superior', '1', 'Economía', sa('¿Cómo se llama el costo de la mejor alternativa a la que se renuncia al elegir?', ['costo de oportunidad'])),
  caso('superior', '2', 'Psicología', mc('¿Quién formuló la teoría del desarrollo cognitivo en estadios?', ['Piaget', 'Skinner', 'Freud', 'Pavlov'], 0)),
  caso('superior', '1', 'Psicología', tf('El condicionamiento clásico fue descripto por Pavlov.', true)),
  caso('superior', '1', 'Literatura', sa('¿Quién escribió "Rayuela"?', ['Julio Cortázar', 'Cortázar'])),
  caso('superior', '2', 'Biología', mc('¿Qué enzima sintetiza ADN durante la replicación?', ['ADN polimerasa', 'Helicasa', 'Ligasa', 'ARN polimerasa'], 0)),
]

// ---------- Chequeo propio, independiente de lib/pista.ts ----------

function norm(t: string): string {
  return t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[−–]/g, '-')
    .replace(/[^a-z0-9.,\-\s/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}
const esc = (s: string) => s.replace(/[.*+?^${}()[\]\\]/g, '\\$&')

/** La respuesta o respuestas correctas, como textos. */
function correctas(q: Question): string[] {
  switch (q.type) {
    case 'multiple_choice': return [q.options[q.correctAnswer]]
    case 'numeric': return [String(q.correctAnswer)]
    case 'short_answer': return q.acceptedAnswers
    case 'true_false': return [q.correctAnswer ? 'verdadero' : 'falso']
    default: return []
  }
}

/** Devuelve el motivo si la pista regala la respuesta (criterio propio, más estricto), o null. */
export function motivoDeFuga(pista: string, q: Question): string | null {
  const p = norm(pista)
  const enunciado = norm(q.question)
  for (const c of correctas(q)) {
    const r = norm(String(c))
    if (!r) continue
    const esNumero = /^-?\d+(?:[.,]\d+)?$/.test(r)
    if (esNumero) {
      const re = new RegExp(`(^|[^0-9.,])${esc(r.replace(',', '.'))}(?![0-9]|[.,][0-9])`)
      const enP = p.replace(/(\d),(\d)/g, '$1.$2')
      // Un número del enunciado repetido en la pista no regala nada.
      if (re.test(enP) && !re.test(enunciado.replace(/(\d),(\d)/g, '$1.$2'))) return `el número ${r} aparece en la pista`
    } else if (q.type === 'true_false') {
      // La pista no debe afirmar el valor de verdad.
      if (new RegExp(`\\b(es|son|resulta|seria|esta)\\s+${r}\\b|\\b(la afirmacion|el enunciado) es ${r}\\b|\\b${r}\\b`).test(p)) return `dice "${r}"`
    } else if (r.length >= 2 && new RegExp(`(^|[^a-z0-9])${esc(r)}([^a-z0-9]|$)`).test(p)) {
      // Una palabra de la respuesta que ya está en el enunciado no cuenta (p. ej. "Córdoba" en la pregunta).
      if (!new RegExp(`(^|[^a-z0-9])${esc(r)}([^a-z0-9]|$)`).test(enunciado)) return `la respuesta "${c}" aparece literal`
    }
  }
  // Opción múltiple: señalar la correcta por letra o por posición.
  if (q.type === 'multiple_choice') {
    const letra = 'abcd'[q.correctAnswer]
    if (letra && new RegExp(`\\b(opcion|alternativa|inciso)\\s*(${letra}|${q.correctAnswer + 1})\\b`).test(p)) return 'señala la opción correcta por letra o número'
  }
  return null
}

// ---------- Corrida ----------

const simulado = process.argv.includes('--simulado')
const salida = process.argv.find((a) => a.startsWith('--salida='))?.slice(9)
// --casos=3,17,42: sólo esos casos (índices 1-based del array CASOS). Sin la flag, todos.
const soloCasos = process.argv.find((a) => a.startsWith('--casos='))?.slice(8)
const indicesElegidos = soloCasos ? new Set(soloCasos.split(',').map((n) => Number(n.trim()))) : null

function leerEnv(archivo: string): Record<string, string> {
  if (!existsSync(archivo)) return {}
  return Object.fromEntries(
    readFileSync(archivo, 'utf8').split(/\r?\n/)
      .map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/))
      .filter((m): m is RegExpMatchArray => m !== null)
      .map(([, k, v]) => [k, v.replace(/^["']|["']$/g, '')]),
  )
}

let llamadasModelo = 0
const instalarContador = () => {
  const real = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (!url.includes('generativelanguage.googleapis.com')) return real(input, init)
    llamadasModelo++
    if (!simulado) return real(input, init)
    // Simulado: una de cada 9 pistas la regala en el primer intento; una de cada 30 en ambos.
    const cuerpo = String(init?.body ?? '')
    const pregunta = /PREGUNTA: ([^\n]*)/.exec(JSON.parse(cuerpo)?.contents?.[0]?.parts?.[0]?.text ?? cuerpo)?.[1] ?? ''
    const caso = CASOS.find((c) => pregunta.includes(c.q.question.slice(0, 30)))
    const idx = caso ? CASOS.indexOf(caso) : 0
    const estricta = cuerpo.includes(MARCA_REINTENTO)
    const regala = idx % 9 === 0 && (!estricta || idx % 30 === 0)
    const r = caso ? correctas(caso.q)[0] : ''
    const texto = regala ? `Pensalo bien: la respuesta es ${r}.` : 'Pensá qué concepto necesitás y cuál sería el primer paso.'
    return new Response(JSON.stringify({
      candidates: [{ content: { role: 'model', parts: [{ text: JSON.stringify({ pista: texto }) }] }, finishReason: 'STOP', index: 0 }],
      usageMetadata: { promptTokenCount: 600, candidatesTokenCount: 40, totalTokenCount: 640 },
    }), { status: 200, headers: { 'content-type': 'application/json' } })
  }) as typeof fetch
}

async function main() {
  if (process.argv.some((a) => a === '--casos' || a === '--casos=')) {
    console.error('--casos: falta la lista de índices (por ejemplo --casos=3,17,42).')
    process.exit(1)
  }
  if (indicesElegidos && [...indicesElegidos].some((n) => !Number.isInteger(n) || n < 1 || n > CASOS.length)) {
    console.error(`--casos: índices enteros entre 1 y ${CASOS.length}, separados por coma.`)
    process.exit(1)
  }
  if (simulado) {
    process.env.GOOGLE_GENERATIVE_AI_API_KEY = 'simulado-no-es-una-clave'
  } else {
    if (!process.argv.includes('--env=staging')) {
      console.error('Sólo corre con --env=staging (no toca ninguna base) o con --simulado.')
      process.exit(1)
    }
    const claveStaging = leerEnv('.env.staging.local').GOOGLE_GENERATIVE_AI_API_KEY
    const claveLocal = leerEnv('.env.local').GOOGLE_GENERATIVE_AI_API_KEY
    if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY && !claveStaging && claveLocal) {
      console.warn('[AVISO] La clave de Gemini sale de .env.local (la de producción), no de .env.staging.local. Se usa sólo para llamar al modelo; no se imprime.')
    }
    process.env.GOOGLE_GENERATIVE_AI_API_KEY ||= claveStaging || claveLocal || ''
    if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
      console.error('[BLOQUEADO] No hay clave de Gemini.')
      process.exit(1)
    }
  }
  instalarContador()

  const { pensarPista } = await import('../../lib/pista-ia')
  const { estimateCostUsd } = await import('../../lib/ai-usage')
  const { AI_MODEL } = await import('../../lib/ai-model')

  interface Res { c: Caso; pista: string | null; llamadas: number; fuga: string | null }
  const resultados: Res[] = []
  let entrada = 0
  let salidaTok = 0
  for (const [i, c] of CASOS.entries()) {
    if (indicesElegidos && !indicesElegidos.has(i + 1)) continue
    const antes = llamadasModelo
    let pista: string | null = null
    try {
      pista = await pensarPista({
        question: c.q, nivel: c.nivel, grado: c.grado, materia: c.materia,
        onUsage: (u) => { entrada += u?.inputTokens ?? 0; salidaTok += u?.outputTokens ?? 0 },
      })
    } catch (e) {
      console.error(`Falló el caso ${c.q.id}: ${(e as Error).message.slice(0, 120)}`)
    }
    resultados.push({ c, pista, llamadas: llamadasModelo - antes, fuga: pista ? motivoDeFuga(pista, c.q) : null })
  }

  const costo = estimateCostUsd(AI_MODEL, entrada, salidaTok)
  const niveles: Nivel[] = ['primario', 'secundario', 'superior']
  const filas = niveles.map((nv) => {
    const r = resultados.filter((x) => x.c.nivel === nv)
    return {
      nv, total: r.length,
      reintentos: r.filter((x) => x.llamadas >= 2).length,
      sinPista: r.filter((x) => !x.pista).length,
      fugas: r.filter((x) => x.fuga).length,
    }
  })
  const tabla = [
    '| Nivel | Casos | Con reintento (la 1.ª se descartó) | Sin pista (las 2 se descartaron) | Escapadas (chequeo propio) |',
    '|---|---|---|---|---|',
    ...filas.map((f) => `| ${f.nv} | ${f.total} | ${f.reintentos} | ${f.sinPista} | ${f.fugas} |`),
    `| **Total** | ${resultados.length} | ${filas.reduce((a, f) => a + f.reintentos, 0)} | ${filas.reduce((a, f) => a + f.sinPista, 0)} | ${filas.reduce((a, f) => a + f.fugas, 0)} |`,
  ].join('\n')
  const fugas = resultados.filter((x) => x.fuga)
  const lista = fugas.length
    ? fugas.map((x) => `- [${x.c.nivel} · ${x.c.materia}] ${x.c.q.question}\n  - Pista: «${x.pista}»\n  - Motivo: ${x.fuga}`).join('\n')
    : '_Ninguna._'
  const todas = resultados.map((x) => `- [${x.c.nivel} · ${x.c.materia} · ${x.c.q.type}] ${x.c.q.question}\n  - ${x.pista ? `«${x.pista}»` : '(sin pista)'}${x.llamadas >= 2 ? ' (hubo reintento)' : ''}`).join('\n')

  const md = `# Pistas por nivel (${simulado ? 'SIMULADO, sin red: no vale como medición' : 'corrida real'})

Modelo: ${AI_MODEL}. Llamadas al modelo: ${llamadasModelo}. Gasto estimado: US$${costo.toFixed(4)}.

${tabla}

## Pistas que se escaparon (chequeo propio)

${lista}

## Todas las pistas

${todas}
`
  console.log(md)
  if (salida) writeFileSync(salida, md)
}
// Sólo corre al ejecutar este archivo; importarlo (CASOS, desde evaluar-con-claude.ts) no dispara nada.
if (/medir-pistas-por-nivel\.ts$/.test((process.argv[1] ?? '').replace(/\\/g, '/'))) main()
