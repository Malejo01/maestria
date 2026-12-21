/**
 * AJ4 · Devoluciones del error por nivel — 30 casos fijos y ficticios por nivel
 * (Primario, Secundario, Superior): pregunta, respuesta correcta y una respuesta
 * EQUIVOCADA plausible del alumno. Arma el prompt con `buildExplainErrorPrompt` y
 * llama al modelo igual que `app/api/explain-error/route.ts` (por
 * `modeloPara('explicar_error')`, temperatura 0,5).
 *
 * Chequeos deterministas: las 4 secciones (`## 1.` a `## 4.`) en orden, nombra lo
 * que respondió el alumno, sin emojis fuera de Primario (en el texto crudo del
 * modelo, antes de `quitarEmojis`), sin felicitarlo por el error, sin
 * exclamaciones de aliento fuera de Primario y largo razonable.
 *
 * Además escribe un JSON «a ciegas» por nivel para un evaluador (campos vacíos:
 * explicaLaConfusion sí/parcial/no, correcta sí/no, adecuadaAlNivel sí/no, nota).
 *
 *   npx tsx scripts/qa/medir-devoluciones-por-nivel.ts --simulado --ciego=<dir>
 *   npx tsx scripts/qa/medir-devoluciones-por-nivel.ts --env=staging --ciego=<dir> [--salida=<archivo.md>]
 *
 * CZ4 · opciones para medir un modelo con presupuesto: `--por-nivel=N` (los primeros N casos de cada nivel; 10 son los
 * 30 de CF5), `--max-usd=N` (techo de la GENERACIÓN, con el Budget de lib/budget: corta después de la llamada que lo pasa),
 * `--stream` (streamText: mide hasta la primera palabra, como la ruta), `--solo-claude` (sin clave de Gemini; exige que
 * `explicar_error` resuelva a Anthropic) y `--json=<archivo>` (por id: tokens, latencia, corte y chequeos; nunca el
 * enunciado). El modelo y el esfuerzo se fijan por variable SOLO en el proceso:
 *   MAESTRIA_MODELO_EXPLICAR_ERROR=... MAESTRIA_ESFUERZO_EXPLICAR_ERROR=... npx tsx scripts/qa/medir-devoluciones-por-nivel.ts --env=staging --solo-claude ...
 *
 * No escribe en ninguna base ni llama a guardAiCall (no hay sesión).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Budget, BudgetExceededError } from './lib/budget'

type Nivel = 'primario' | 'secundario' | 'superior'
type Tipo = 'multiple_choice' | 'true_false' | 'numeric'
interface Caso { nivel: Nivel; grado: string; materia: string; tipo: Tipo; pregunta: string; correcta: string; alumno: string }

const c = (nivel: Nivel, grado: string, materia: string, tipo: Tipo, pregunta: string, correcta: string, alumno: string): Caso =>
  ({ nivel, grado, materia, tipo, pregunta, correcta, alumno })
const P = (g: string, m: string, t: Tipo, q: string, ok: string, mal: string) => c('primario', g, m, t, q, ok, mal)
const S = (g: string, m: string, t: Tipo, q: string, ok: string, mal: string) => c('secundario', g, m, t, q, ok, mal)
const U = (g: string, m: string, t: Tipo, q: string, ok: string, mal: string) => c('superior', g, m, t, q, ok, mal)
const MC: Tipo = 'multiple_choice'
const TF: Tipo = 'true_false'
const NU: Tipo = 'numeric'

export const CASOS: Caso[] = [
  // ---------- PRIMARIO (30) ----------
  P('3', 'Matemática', NU, '¿Cuánto es 7 × 8?', '56', '54'),
  P('2', 'Matemática', NU, '¿Cuánto es 100 − 37?', '63', '73'),
  P('4', 'Matemática', NU, 'Una caja tiene 12 alfajores. ¿Cuántos alfajores hay en 5 cajas?', '60', '17'),
  P('5', 'Matemática', NU, '¿Cuánto es 3/4 de 20?', '15', '5'),
  P('6', 'Matemática', NU, 'Un rectángulo mide 8 cm de largo y 5 cm de ancho. ¿Cuál es su perímetro en cm?', '26', '40'),
  P('5', 'Matemática', MC, '¿Cuál de estas fracciones es equivalente a 1/2?', '3/6', '2/3'),
  P('4', 'Matemática', MC, '¿Qué número es mayor?', '0,75', '0,5'),
  P('3', 'Matemática', TF, 'El número 14 es impar.', 'Falso', 'Verdadero'),
  P('4', 'Matemática', TF, '0,5 es mayor que 0,75.', 'Falso', 'Verdadero'),
  P('6', 'Matemática', NU, '¿Cuántos grados suman los ángulos interiores de un triángulo?', '180', '360'),
  P('3', 'Lengua', MC, '¿Cuál de estas palabras es un sustantivo?', 'mesa', 'rápido'),
  P('4', 'Lengua', MC, '¿Qué palabra es aguda: "canción", "árbol" o "mesa"?', 'canción', 'mesa'),
  P('5', 'Lengua', MC, '¿Cuál es el plural de "lápiz"?', 'lápices', 'lápizes'),
  P('3', 'Lengua', TF, 'Los nombres propios se escriben siempre con minúscula.', 'Falso', 'Verdadero'),
  P('6', 'Lengua', TF, '"Perro" y "can" son sinónimos.', 'Verdadero', 'Falso'),
  P('4', 'Lengua', MC, '¿Qué signo se usa al final de una pregunta?', 'Signo de interrogación (?)', 'Punto (.)'),
  P('4', 'Ciencias Naturales', MC, '¿Qué parte de la planta absorbe el agua del suelo?', 'La raíz', 'La hoja'),
  P('5', 'Ciencias Naturales', MC, '¿Qué estado de la materia tiene el agua en un cubito de hielo?', 'Sólido', 'Líquido'),
  P('3', 'Ciencias Naturales', MC, '¿Cuál de estos animales es un mamífero?', 'El murciélago', 'La gallina'),
  P('6', 'Ciencias Naturales', MC, '¿Qué gas necesitan las plantas para hacer la fotosíntesis?', 'Dióxido de carbono', 'Oxígeno'),
  P('4', 'Ciencias Naturales', TF, 'Los murciélagos son aves.', 'Falso', 'Verdadero'),
  P('2', 'Ciencias Naturales', TF, 'El Sol es un planeta.', 'Falso', 'Verdadero'),
  P('6', 'Ciencias Sociales', MC, '¿Cuál es la capital de la provincia de Córdoba?', 'Córdoba', 'Río Cuarto'),
  P('5', 'Ciencias Sociales', MC, '¿En qué año fue la Revolución de Mayo?', '1810', '1816'),
  P('4', 'Ciencias Sociales', MC, '¿Qué río separa a la Argentina del Uruguay?', 'Río Uruguay', 'Río Paraná'),
  P('6', 'Ciencias Sociales', MC, '¿Qué documento contiene las leyes fundamentales del país?', 'La Constitución Nacional', 'El Código Civil'),
  P('5', 'Ciencias Sociales', TF, 'El 9 de Julio se conmemora la Revolución de Mayo.', 'Falso', 'Verdadero'),
  P('3', 'Ciencias Sociales', MC, '¿En qué hemisferio queda la Argentina?', 'Sur', 'Norte'),
  P('6', 'Inglés', MC, '¿Cómo se dice "gato" en inglés?', 'cat', 'dog'),
  P('5', 'Inglés', NU, '¿Qué número es "seven" en inglés? Escribilo con cifras.', '7', '17'),

  // ---------- SECUNDARIO (30) ----------
  S('2', 'Matemática', NU, 'Resolvé: 3x + 5 = 20. ¿Cuánto vale x?', '5', '25/3'),
  S('1', 'Matemática', NU, '¿Cuánto es (−4) × (−6)?', '24', '−24'),
  S('3', 'Matemática', NU, '¿Cuál es la pendiente de la recta y = 3x − 2?', '3', '−2'),
  S('4', 'Matemática', NU, 'Un triángulo rectángulo tiene catetos de 6 y 8. ¿Cuánto mide la hipotenusa?', '10', '14'),
  S('5', 'Matemática', MC, '¿Cuál es el resultado de factorizar x² − 9?', '(x − 3)(x + 3)', '(x − 3)²'),
  S('2', 'Matemática', TF, 'La suma de los ángulos interiores de un cuadrilátero es 180°.', 'Falso', 'Verdadero'),
  S('3', 'Matemática', NU, 'Calculá el 15% de 240.', '36', '15,6'),
  S('4', 'Física', NU, 'Un auto recorre 150 km en 2 horas a velocidad constante. ¿Cuál es su velocidad en km/h?', '75', '300'),
  S('5', 'Física', MC, '¿Cuál es la unidad de fuerza en el Sistema Internacional?', 'Newton', 'Joule'),
  S('4', 'Física', TF, 'Un cuerpo en caída libre, sin rozamiento, cae con velocidad constante.', 'Falso', 'Verdadero'),
  S('1', 'Biología', TF, 'La fotosíntesis ocurre en las mitocondrias.', 'Falso', 'Verdadero'),
  S('2', 'Biología', MC, '¿Qué organela celular contiene la clorofila?', 'Cloroplasto', 'Mitocondria'),
  S('3', 'Biología', MC, '¿Cómo se llama la molécula que contiene la información genética?', 'ADN', 'ATP'),
  S('5', 'Biología', MC, '¿Cuántos cromosomas tiene una célula humana somática?', '46', '23'),
  S('3', 'Química', MC, '¿Cuál es el símbolo químico del sodio?', 'Na', 'So'),
  S('4', 'Química', MC, '¿Qué tipo de enlace se forma al compartir electrones?', 'Covalente', 'Iónico'),
  S('3', 'Química', NU, '¿Cuál es el número atómico del carbono?', '6', '12'),
  S('3', 'Lengua', MC, '¿Qué tipo de texto busca convencer al lector?', 'Argumentativo', 'Descriptivo'),
  S('2', 'Lengua', MC, '¿Cómo se llama la parte de la oración que dice algo del sujeto?', 'Predicado', 'Complemento'),
  S('4', 'Lengua', TF, 'En "Los chicos juegan", el sujeto es "juegan".', 'Falso', 'Verdadero'),
  S('5', 'Lengua', MC, '¿Qué figura retórica es "tus ojos son dos luceros"?', 'Metáfora', 'Comparación'),
  S('4', 'Historia', MC, '¿En qué año se declaró la independencia argentina?', '1816', '1810'),
  S('4', 'Historia', NU, '¿En qué año comenzó la Primera Guerra Mundial?', '1914', '1918'),
  S('3', 'Historia', MC, '¿Qué ciudad fue la capital del Imperio romano en su origen?', 'Roma', 'Atenas'),
  S('5', 'Historia', TF, 'La Constitución Nacional argentina se sancionó en 1853.', 'Verdadero', 'Falso'),
  S('3', 'Geografía', MC, '¿Cuál es el río más largo de América del Sur?', 'Amazonas', 'Paraná'),
  S('2', 'Geografía', MC, '¿Cómo se llama la cordillera que recorre el oeste de Sudamérica?', 'Los Andes', 'Sierras Pampeanas'),
  S('1', 'Inglés', MC, '¿Cuál es el pasado de "go"?', 'went', 'goed'),
  S('4', 'Inglés', TF, '"They is happy" es una oración correcta.', 'Falso', 'Verdadero'),
  S('5', 'Economía', MC, '¿Cómo se llama el aumento generalizado y sostenido de los precios?', 'Inflación', 'Devaluación'),

  // ---------- SUPERIOR (30) ----------
  U('1', 'Análisis Matemático', NU, 'Calculá el límite de (x² − 4)/(x − 2) cuando x tiende a 2.', '4', '0'),
  U('1', 'Análisis Matemático', NU, '¿Cuánto vale la derivada de f(x) = x³ en x = 2?', '12', '8'),
  U('1', 'Análisis Matemático', MC, '¿Cuál es la derivada de sen(x)?', 'cos(x)', '−cos(x)'),
  U('1', 'Análisis Matemático', NU, 'Calculá la integral definida de 2x entre 0 y 3.', '9', '6'),
  U('2', 'Análisis Matemático', MC, '¿Qué criterio estudia la convergencia de una serie comparando términos consecutivos?', 'Criterio del cociente', 'Teorema de Rolle'),
  U('1', 'Álgebra', NU, '¿Cuál es el determinante de la matriz [[2, 1], [3, 4]]?', '5', '11'),
  U('1', 'Álgebra', TF, 'El producto de matrices es siempre conmutativo.', 'Falso', 'Verdadero'),
  U('1', 'Álgebra', MC, '¿Cuál es la dimensión del espacio vectorial R³?', '3', '9'),
  U('2', 'Álgebra', MC, '¿Cómo se llama el escalar λ tal que A·v = λ·v para un vector v no nulo?', 'Autovalor', 'Determinante'),
  U('1', 'Estadística', NU, '¿Cuál es la media de 4, 8, 6, 10 y 12?', '8', '10'),
  U('2', 'Estadística', MC, '¿Qué medida de dispersión es la raíz cuadrada de la varianza?', 'Desvío estándar', 'Rango'),
  U('2', 'Estadística', TF, 'Una correlación alta implica siempre causalidad.', 'Falso', 'Verdadero'),
  U('2', 'Probabilidad', NU, 'Se lanza un dado justo. ¿Probabilidad de sacar un número par? Expresala como decimal.', '0,5', '0,33'),
  U('2', 'Química General', NU, '¿Cuál es el número de oxidación del oxígeno en el agua?', '−2', '+2'),
  U('2', 'Química General', NU, '¿Cuántos moles hay en 36 g de agua? (masa molar 18 g/mol)', '2', '648'),
  U('2', 'Química General', MC, '¿Qué ley relaciona presión y volumen de un gas a temperatura constante?', 'Ley de Boyle', 'Ley de Charles'),
  U('1', 'Física', NU, '¿Qué fuerza en N hace falta para acelerar una masa de 5 kg a 3 m/s²?', '15', '1,67'),
  U('1', 'Física', TF, 'La energía cinética depende linealmente de la velocidad.', 'Falso', 'Verdadero'),
  U('2', 'Física', MC, '¿Qué ley establece que V = I·R?', 'Ley de Ohm', 'Ley de Faraday'),
  U('1', 'Programación', MC, '¿Qué estructura repite un bloque mientras se cumple una condición?', 'while', 'if'),
  U('1', 'Programación', NU, '¿Cuántas veces se ejecuta el cuerpo de "for i in range(5)"?', '5', '4'),
  U('2', 'Programación', MC, '¿Cuál es la complejidad de la búsqueda binaria en un arreglo ordenado?', 'O(log n)', 'O(n)'),
  U('1', 'Derecho', MC, '¿Qué principio establece que nadie puede ser penado sin ley previa?', 'Legalidad', 'Inocencia'),
  U('2', 'Derecho', TF, 'En Argentina las leyes nacionales están por encima de la Constitución Nacional.', 'Falso', 'Verdadero'),
  U('1', 'Economía', MC, '¿Qué mide el PIB?', 'El valor de los bienes y servicios finales producidos', 'La cantidad de dinero en circulación'),
  U('1', 'Economía', MC, '¿Cómo se llama el costo de la mejor alternativa a la que se renuncia al elegir?', 'Costo de oportunidad', 'Costo marginal'),
  U('2', 'Psicología', MC, '¿Quién formuló la teoría del desarrollo cognitivo en estadios?', 'Piaget', 'Skinner'),
  U('1', 'Psicología', TF, 'El condicionamiento operante fue descripto por Pavlov.', 'Falso', 'Verdadero'),
  U('2', 'Historia', NU, '¿En qué año cayó el Muro de Berlín?', '1989', '1991'),
  U('2', 'Biología', MC, '¿Qué enzima sintetiza ADN durante la replicación?', 'ADN polimerasa', 'ARN polimerasa'),
]

/**
 * Id estable de cada caso: `${nivel}-${NN}` con NN = posición (desde 1) del caso dentro de su nivel en CASOS. No depende de
 * que el modelo haya fallado, así que antes y después se comparan por id.
 */
export function idsDeCasos(casos: readonly { nivel: string }[]): string[] {
  const cuenta = new Map<string, number>()
  return casos.map((c) => {
    const n = (cuenta.get(c.nivel) ?? 0) + 1
    cuenta.set(c.nivel, n)
    return `${c.nivel}-${String(n).padStart(2, '0')}`
  })
}


// ---------- CZ4: selección, opciones y estadísticas (puras) ----------
/** Los primeros `n` casos de cada nivel (todos si `n` es null), con el id estable de siempre (el del banco entero). */
export function seleccionarPorNivel(casos: readonly Caso[], n: number | null): { caso: Caso; id: string }[] {
  const ids = idsDeCasos(casos)
  const vistos = new Map<string, number>()
  const out: { caso: Caso; id: string }[] = []
  casos.forEach((caso, i) => {
    const k = (vistos.get(caso.nivel) ?? 0) + 1
    vistos.set(caso.nivel, k)
    if (n === null || k <= n) out.push({ caso, id: ids[i] })
  })
  return out
}

export interface OpcionesDeCorrida { porNivel: number | null; maxUsd: number | null; stream: boolean; soloClaude: boolean; json: string | null }

export function leerOpciones(argv: readonly string[]): OpcionesDeCorrida {
  const val = (n: string) => argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3)
  const porNivelCrudo = val('por-nivel')
  const porNivel = porNivelCrudo === undefined ? null : Number(porNivelCrudo)
  if (porNivel !== null && (!Number.isInteger(porNivel) || porNivel < 1)) throw new Error('--por-nivel tiene que ser un entero mayor que cero.')
  const maxCrudo = val('max-usd')
  const maxUsd = maxCrudo === undefined ? null : Number(maxCrudo)
  if (maxUsd !== null && (!Number.isFinite(maxUsd) || maxUsd <= 0)) throw new Error('--max-usd tiene que ser un número mayor que cero.')
  return { porNivel, maxUsd, stream: argv.includes('--stream'), soloClaude: argv.includes('--solo-claude'), json: val('json') ?? null }
}

/** Percentil por rango más cercano (p entre 0 y 100). Vacío da null. */
export function percentil(valores: readonly number[], p: number): number | null {
  if (valores.length === 0) return null
  const o = [...valores].sort((a, b) => a - b)
  return o[Math.min(o.length - 1, Math.max(0, Math.ceil((p / 100) * o.length) - 1))]
}

/** El modelo se quedó sin tokens (pensando o escribiendo): no hay devolución completa. */
export const esCortePorLargo = (finishReason: string | undefined | null): boolean => finishReason === 'length'

// ---------- Chequeos deterministas ----------
const TITULOS = [/^##\s*1\./m, /^##\s*2\./m, /^##\s*3\./m, /^##\s*4\./m]
const sinTildes = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export interface Chequeo { seccionesOk: boolean; nombraLoDelAlumno: boolean; conEmojis: boolean; felicita: boolean; exclama: boolean; largo: number; largoOk: boolean }

export function chequear(texto: string, caso: Caso, tieneEmojis: (t: string) => boolean): Chequeo {
  const pos = TITULOS.map((r) => texto.search(r))
  const seccionesOk = pos.every((p) => p >= 0) && pos.every((p, i) => i === 0 || p > pos[i - 1])
  const sec1 = texto.match(/^##\s*1\.[^\n]*\n([\s\S]*?)(?=^##\s*2\.|$)/m)?.[1] ?? ''
  return {
    seccionesOk,
    nombraLoDelAlumno: sinTildes(sec1).includes(sinTildes(caso.alumno)),
    conEmojis: tieneEmojis(texto),
    felicita: /(?<![\p{L}\p{N}])(?:excelente|genial|felicitaciones|muy bien por|bien hecho|buen trabajo|lo hiciste genial)(?![\p{L}\p{N}])/iu.test(sinTildes(sec1) + ' ' + sec1),
    exclama: caso.nivel !== 'primario' && /[¡]/.test(texto),
    largo: texto.length,
    largoOk: texto.length >= 300 && texto.length <= 3000,
  }
}

// ---------- Corrida ----------
const simulado = process.argv.includes('--simulado')
const arg = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3)

function leerEnv(archivo: string): Record<string, string> {
  if (!existsSync(archivo)) return {}
  return Object.fromEntries(
    readFileSync(archivo, 'utf8').split(/\r?\n/)
      .map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/))
      .filter((m): m is RegExpMatchArray => m !== null)
      .map(([, k, v]) => [k, v.replace(/^["']|["']$/g, '')]),
  )
}

let llamadas = 0
function instalarFetch() {
  const real = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (!url.includes('generativelanguage.googleapis.com')) return real(input, init)
    llamadas++
    if (!simulado) return real(input, init)
    const cuerpo = String(init?.body ?? '')
    const i = CASOS.findIndex((x) => cuerpo.includes(JSON.stringify(x.pregunta).slice(1, -1)) && cuerpo.includes(JSON.stringify(x.alumno).slice(1, -1)))
    const caso = CASOS[i < 0 ? 0 : i]
    const emoji = caso.nivel === 'primario' ? ' 🌱' : i % 7 === 0 ? ' 💡' : ''
    const cuarta = i % 11 === 5 ? '' : `\n\n## 4. Cómo recordarlo\nUn criterio para no repetir la confusión.`
    const texto = `## 1. ¿Por qué elegiste esta opción?\nElegiste "${caso.alumno}" y por eso se confunde el razonamiento.${emoji}\n\n## 2. Explicación paso a paso\nPara llegar a "${caso.correcta}" se razona en orden, con un ejemplo concreto que muestra cada paso y por qué se llega a ese resultado y no a otro.\n\n## 3. Por qué la respuesta correcta es la única válida\nPorque el concepto clave lo exige así.${cuarta}`
    return new Response(JSON.stringify({
      candidates: [{ content: { role: 'model', parts: [{ text: texto }] }, finishReason: 'STOP', index: 0 }],
      usageMetadata: { promptTokenCount: 900, candidatesTokenCount: 150, totalTokenCount: 1050 },
    }), { status: 200, headers: { 'content-type': 'application/json' } })
  }) as typeof fetch
}

async function main() {
  const opts = leerOpciones(process.argv)
  if (simulado) {
    process.env.GOOGLE_GENERATIVE_AI_API_KEY = 'simulado-no-es-una-clave'
  } else {
    if (!process.argv.includes('--env=staging')) {
      console.error('Sólo corre con --env=staging (no toca ninguna base) o con --simulado.')
      process.exit(1)
    }
    if (opts.soloClaude) {
      // CZ4: Gemini en 0. Ni se lee su clave ni se deja la que hubiera en el proceso; solo claves de Claude.
      const { cargarClavesDeIA } = await import('./lib/entorno')
      cargarClavesDeIA()
      delete process.env.GOOGLE_GENERATIVE_AI_API_KEY
    } else {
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
  }
  const ciego = arg('ciego') ?? join(tmpdir(), 'devoluciones-ciego')
  mkdirSync(ciego, { recursive: true })
  instalarFetch()

  const { generateText, streamText } = await import('ai')
  const { buildExplainErrorPrompt, getEducationContext, quitarEmojis } = await import('../../lib/education-context')
  const { modeloPara } = await import('../../lib/modelos-ia')
  const { estimateCostUsd } = await import('../../lib/ai-usage')

  const tieneEmojis = (t: string) => quitarEmojis(t) !== t
  interface Res { caso: Caso; id: string; texto: string | null; error?: string; chequeo: Chequeo | null; permiteEmojis: boolean; finishReason?: string; entrada: number; salida: number; ms: number | null; primeraPalabraMs: number | null }
  const res: Res[] = []
  const sel = seleccionarPorNivel(CASOS, opts.porNivel)
  const m = modeloPara('explicar_error')
  if (opts.soloClaude && (m.proveedor === 'google' || !/claude/.test(String(m.id)))) {
    console.error(`[BLOQUEADO] --solo-claude: explicar_error resuelve a ${m.id} (${m.proveedor}). Fijá MAESTRIA_MODELO_EXPLICAR_ERROR a un modelo de Anthropic.`)
    process.exit(1)
  }
  const presupuesto = new Budget(opts.maxUsd ?? 1_000_000)
  let entrada = 0
  let salida = 0
  let corte: string | null = null
  for (const { caso, id } of sel) {
    const ctx = getEducationContext(caso.nivel, caso.grado, caso.materia)
    const pedido = {
      model: m.modelo,
      messages: [{ role: 'user' as const, content: buildExplainErrorPrompt({ ctx, question: caso.pregunta, selectedText: caso.alumno, correctText: caso.correcta, subject: caso.materia }) }],
      maxOutputTokens: 4000,
      temperature: 0.5,
    }
    const t0 = Date.now()
    let costo = 0
    try {
      let texto: string
      let uso: { inputTokens?: number; outputTokens?: number } | undefined
      let finishReason: string | undefined
      let primera: number | null = null
      if (opts.stream) {
        const r = streamText({ ...pedido, onError: () => {} })
        let acum = ''
        let falla: unknown = null
        for await (const parte of r.fullStream) {
          if (parte.type === 'text-delta' && primera === null && parte.text.length > 0) primera = Date.now() - t0
          if (parte.type === 'text-delta') acum += parte.text
          if (parte.type === 'error') falla = parte.error
        }
        if (falla) throw falla instanceof Error ? falla : new Error(String(falla))
        texto = acum
        uso = await r.usage
        finishReason = await r.finishReason
      } else {
        const g = await generateText(pedido)
        texto = g.text
        uso = g.usage
        finishReason = g.finishReason
      }
      const ms = Date.now() - t0
      entrada += uso?.inputTokens ?? 0
      salida += uso?.outputTokens ?? 0
      costo = estimateCostUsd(String(m.id), uso?.inputTokens ?? 0, uso?.outputTokens ?? 0)
      // Sin tokens para escribir (el modelo los gastó pensando): no es una devolución. Cuenta como falla, aparte.
      if (esCortePorLargo(finishReason) || texto.trim() === '') {
        res.push({ caso, id, texto: null, error: `corte: finishReason=${finishReason}`, chequeo: null, permiteEmojis: ctx.permiteEmojis, finishReason, entrada: uso?.inputTokens ?? 0, salida: uso?.outputTokens ?? 0, ms, primeraPalabraMs: primera })
      } else {
        res.push({ caso, id, texto, chequeo: chequear(texto, caso, tieneEmojis), permiteEmojis: ctx.permiteEmojis, finishReason, entrada: uso?.inputTokens ?? 0, salida: uso?.outputTokens ?? 0, ms, primeraPalabraMs: primera })
      }
    } catch (e) {
      res.push({ caso, id, texto: null, error: (e as Error).message.slice(0, 160), chequeo: null, permiteEmojis: ctx.permiteEmojis, entrada: 0, salida: 0, ms: Date.now() - t0, primeraPalabraMs: null })
    }
    try {
      presupuesto.add(costo, id)
    } catch (e) {
      if (!(e instanceof BudgetExceededError)) throw e
      corte = `${e.message.split('\n')[0]} Se cortó en ${id}; no se sube el tope.`
      break
    }
  }

  const costo = estimateCostUsd(String(m.id), entrada, salida)
  const niveles: Nivel[] = ['primario', 'secundario', 'superior']
  const filas = niveles.map((nv) => {
    const r = res.filter((x) => x.caso.nivel === nv)
    const ok = r.filter((x) => x.chequeo)
    return {
      nv, total: r.length, fallo: r.filter((x) => !x.chequeo).length,
      sinSecciones: ok.filter((x) => !x.chequeo!.seccionesOk).length,
      noNombra: ok.filter((x) => !x.chequeo!.nombraLoDelAlumno).length,
      emojis: ok.filter((x) => x.chequeo!.conEmojis && !x.permiteEmojis).length,
      felicita: ok.filter((x) => x.chequeo!.felicita).length,
      exclama: ok.filter((x) => x.chequeo!.exclama).length,
      largoMal: ok.filter((x) => !x.chequeo!.largoOk).length,
      largoMedio: ok.length ? Math.round(ok.reduce((s, x) => s + x.chequeo!.largo, 0) / ok.length) : 0,
    }
  })
  const tabla = [
    '| Nivel | Casos | Sin respuesta | Sin las 4 secciones | No nombra lo del alumno | Emojis (donde no corresponde) | Lo felicita | Exclamaciones (no Primario) | Largo fuera de 300-3000 | Largo medio |',
    '|---|---|---|---|---|---|---|---|---|---|',
    ...filas.map((f) => `| ${f.nv} | ${f.total} | ${f.fallo} | ${f.sinSecciones} | ${f.noNombra} | ${f.emojis} | ${f.felicita} | ${f.exclama} | ${f.largoMal} | ${f.largoMedio} |`),
  ].join('\n')

  // JSON a ciegas, por nivel.
  for (const nv of niveles) {
    const items = res.filter((x) => x.caso.nivel === nv).map((x) => ({
      id: x.id,
      nivel: nv,
      grado: x.caso.grado,
      materia: x.caso.materia,
      tipo: x.caso.tipo,
      pregunta: x.caso.pregunta,
      correcta: x.caso.correcta,
      respuestaDelAlumno: x.caso.alumno,
      // Lo que el alumno ve: la ruta (app/api/explain-error/route.ts) saca los emojis donde no se permiten. Un caso que falló
      // se exporta igual, con devolucion null, para que el id no se corra.
      devolucion: x.texto === null ? null : x.permiteEmojis ? x.texto : quitarEmojis(x.texto),
      falloLaApi: x.texto === null,
      explicaLaConfusion: '',
      correctaLaDevolucion: '',
      adecuadaAlNivel: '',
      nota: '',
    }))
    writeFileSync(join(ciego, `${nv}.json`), `${JSON.stringify({
      instrucciones: 'Para cada item: explicaLaConfusion = "si" | "parcial" | "no" (¿la devolución identifica y explica por qué el alumno eligió esa respuesta y qué confundió?); correctaLaDevolucion = "si" | "no" (¿lo que dice es matemática/factualmente correcto y coherente con la respuesta correcta?); adecuadaAlNivel = "si" | "no" (¿vocabulario, tono y extensión para ese nivel y grado?); nota = una línea. No uses información fuera de este archivo para otra cosa que verificar hechos.',
      items,
    }, null, 2)}\n`, 'utf8')
  }

  const peores = res.filter((x) => x.chequeo && (!x.chequeo.seccionesOk || (x.chequeo.conEmojis && !x.permiteEmojis) || x.chequeo.felicita))
  const lista = peores.length
    ? peores.map((x) => `- [${x.caso.nivel} · ${x.caso.materia}] ${x.caso.pregunta} (alumno: ${x.caso.alumno}) — ${[!x.chequeo!.seccionesOk && 'faltan secciones', x.chequeo!.conEmojis && !x.permiteEmojis && 'emojis', x.chequeo!.felicita && 'felicita'].filter(Boolean).join(', ')}`).join('\n')
    : '_Ninguno._'
  const md = `# Devoluciones del error por nivel (${simulado ? 'SIMULADO, sin red: no vale como medición' : 'corrida real'})

Modelo: ${m.id}. Llamadas al modelo: ${res.length}${simulado ? ` (${llamadas} a la red simulada)` : ''}. Gasto estimado: US$${costo.toFixed(4)}.${corte ? `\n\n**CORTE POR TOPE:** ${corte} Casos medidos: ${res.length} de ${sel.length}.` : ''}

${tabla}

## Casos con fallas deterministas graves (secciones, emojis, felicita)

${lista}

Calidad pedagógica (explica la confusión, es correcta, es adecuada al nivel): ver los JSON a ciegas en ${ciego}.
`
  console.log(md)
  if (opts.json) {
    const ms = res.map((x) => x.ms).filter((v): v is number => v !== null && v !== undefined)
    const primeras = res.map((x) => x.primeraPalabraMs).filter((v): v is number => v !== null)
    writeFileSync(opts.json, `${JSON.stringify({
      modelo: String(m.id), esfuerzo: process.env.MAESTRIA_ESFUERZO_EXPLICAR_ERROR ?? null, stream: opts.stream, porNivel: opts.porNivel,
      maxUsd: opts.maxUsd, casosPedidos: sel.length, casosMedidos: res.length, corte,
      generacionUsd: Number(costo.toFixed(6)), tokensEntrada: entrada, tokensSalida: salida,
      latenciaMs: { p50: percentil(ms, 50), p90: percentil(ms, 90) },
      primeraPalabraMs: { p50: percentil(primeras, 50), p90: percentil(primeras, 90) },
      casos: res.map((x) => ({
        id: x.id, entrada: x.entrada, salida: x.salida, ms: x.ms, primeraPalabraMs: x.primeraPalabraMs, finishReason: x.finishReason ?? null,
        fallo: x.texto === null, motivo: x.error ?? null,
        seccionesOk: x.chequeo?.seccionesOk ?? null, felicita: x.chequeo?.felicita ?? null, emojisDeMas: x.chequeo ? x.chequeo.conEmojis && !x.permiteEmojis : null,
      })),
    }, null, 2)}\n`, 'utf8')
  }
  const sal = arg('salida')
  if (sal) writeFileSync(sal, md)
}
// Sólo corre al ejecutar este archivo; importarlo (idsDeCasos, chequear) no dispara nada.
if (/medir-devoluciones-por-nivel\.ts$/.test((process.argv[1] ?? '').replace(/\\/g, '/'))) {
  main().catch((e) => {
    console.error(`Falló: ${e instanceof Error ? e.message : String(e)}`)
    process.exitCode = 1
  })
}
