/**
 * Tanda AM · AM0 — Medir el esfuerzo de Claude Haiku 5.5 por uso. Sólo medición:
 * no cambia ningún valor por defecto ni escribe en ninguna base (no toca ai_usage_log).
 *
 * Para cada uso (generación de cuestionarios, pista, devolución del error, lectura
 * de programa) mide Claude Haiku 5.5 con `ninguno`, `bajo` y `medio`, con los mismos
 * casos y las mismas llamadas de la app que scripts/qa/comparar-por-uso.ts. El
 * esfuerzo se fija proceso adentro con MAESTRIA_MODELO_<USO> y MAESTRIA_ESFUERZO_<USO>
 * (y MAESTRIA_MODELO_RESPALDO=ninguno: una falla de Claude no cae a Gemini y no se
 * mide a Gemini por error).
 *
 * Mide, por uso y variante: p50 y p90 de latencia, costo por llamada (tokens de
 * entrada y salida; los de pensamiento van en la salida: `usage.outputTokens` ya los
 * incluye en el AI SDK v6, y por las dudas se toma el mayor entre ése y texto +
 * razonamiento), cuántas salidas tutean y la calidad:
 *   - pista: juez de AJ (Claude Opus por `evaluadorDeCalidad()`): regala la respuesta
 *     (si/rodeo), inventa material (acá «contenido falso»), orienta (acá «nivel
 *     adecuado»). Buena = no regala, no inventa, orienta y no tutea;
 *   - devolución: juez de AJ: explica la confusión, correcta (= «contenido falso» si
 *     no lo es), adecuada al nivel. Buena = las tres en «si» y no tutea;
 *   - generación: preguntas válidas sobre pedidas, repetidas y tipos pedidos vs.
 *     obtenidos. Calidad = % de preguntas válidas sobre pedidas;
 *   - lectura: unidades y temas leídos vs. los esperados de los programas embebidos.
 *     Buena = unidades exactas y al menos 80 % de los temas esperados.
 * El juez no sabe qué variante generó cada salida (ids opacos).
 *
 * Regla de elección, por uso: gana la variante más rápida (p50), salvo que otra
 * mejore la calidad en 5 puntos porcentuales o más con 2 s o menos de p50 de más.
 *
 *   npx tsx scripts/qa/medir-esfuerzo.ts                              (= --simulado: modelos falsos, US$ 0)
 *   npx tsx scripts/qa/medir-esfuerzo.ts --real --casos=5 --max-usd=1.5
 *
 * --real llama de verdad y cuesta plata: lo corre el lead. Corta ANTES de pasar
 * --max-usd (contando Haiku y juez, con el costo mayor visto hasta el momento como
 * estimación de la próxima llamada). Lee de .env.staging.local / .env.local SÓLO las
 * claves de los proveedores (scripts/qa/lib/entorno.ts) y nunca las imprime.
 * Con --simulado el informe va al directorio temporal; con --real, a
 * docs/calidad/claude-principal-2026-12-03.md.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { generateObject, generateText, type LanguageModel } from 'ai'
import { z } from 'zod'
import { cargarClavesDeIA } from './lib/entorno'

export type Variante = 'ninguno' | 'bajo' | 'medio'
export const VARIANTES: readonly Variante[] = ['ninguno', 'bajo', 'medio']
export const USOS = ['generacion', 'pista', 'devolucion', 'lectura'] as const
export type Uso = (typeof USOS)[number]

const HAIKU = { spec: 'anthropic/claude-haiku-5-5', id: 'claude-haiku-5-5' }
const FECHA = '2026-12-03'

// ─── Funciones puras (con test) ──────────────────────────────────────────────

/** Formas de tuteo que la app no usa (voseo rioplatense). */
const TUTEO = /(?<![\p{L}\p{N}])(tú|puedes|tienes|fíjate|recuerda|intenta|sabes|quieres|debes|eres)(?![\p{L}\p{N}])/iu
export function tutea(texto: string): boolean {
  return TUTEO.test(texto)
}

export function percentil(xs: number[], p: number): number {
  if (!xs.length) return 0
  const o = [...xs].sort((a, b) => a - b)
  return o[Math.min(o.length - 1, Math.floor(o.length * p))]
}

interface UsoDelSdk {
  inputTokens?: number
  outputTokens?: number
  reasoningTokens?: number
  outputTokenDetails?: { textTokens?: number; reasoningTokens?: number }
}
/** Tokens a cobrar. Los de pensamiento se cobran como salida: se toma el mayor entre el total y texto + razonamiento. */
export function tokensDe(u: UsoDelSdk | undefined): { entrada: number; salida: number } {
  if (!u) return { entrada: 0, salida: 0 }
  const razon = u.outputTokenDetails?.reasoningTokens ?? u.reasoningTokens ?? 0
  const texto = u.outputTokenDetails?.textTokens ?? 0
  return { entrada: u.inputTokens ?? 0, salida: Math.max(u.outputTokens ?? 0, texto + razon) }
}

export interface FilaDeEleccion {
  variante: Variante
  p50: number
  /** 0 a 100, o null si no hay veredictos. */
  calidad: number | null
}

/**
 * Más rápida (p50), salvo que otra mejore la calidad en >= 5 puntos con <= +2 s de p50 respecto de la más rápida.
 * Entre las que cumplen, la de mayor calidad (a igual calidad, la más rápida).
 */
export function elegir(filas: FilaDeEleccion[]): { variante: Variante; motivo: string } | null {
  if (!filas.length) return null
  const rapida = [...filas].sort((a, b) => a.p50 - b.p50)[0]
  const mejores = filas
    .filter((f) => f !== rapida && f.calidad !== null && rapida.calidad !== null && f.calidad - rapida.calidad >= 5 && f.p50 - rapida.p50 <= 2000)
    .sort((a, b) => (b.calidad as number) - (a.calidad as number) || a.p50 - b.p50)
  if (mejores.length) {
    const g = mejores[0]
    return { variante: g.variante, motivo: `mejora la calidad en ${((g.calidad as number) - (rapida.calidad as number)).toFixed(0)} puntos sobre la más rápida (${rapida.variante}) con ${((g.p50 - rapida.p50) / 1000).toFixed(1)} s más de p50` }
  }
  return { variante: rapida.variante, motivo: 'la más rápida; ninguna otra mejora la calidad en 5 puntos con 2 s o menos de p50 de más' }
}

/** Uso medido cuya variante hereda cada uso de `USOS_IA` que no se mide. */
export const PARECIDO: Record<string, Uso> = {
  generar_cuestionario: 'generacion',
  revancha: 'generacion',
  pista: 'pista',
  explicar_error: 'devolucion',
  corregir: 'devolucion',
  ensayo: 'devolucion',
  extraer_programa: 'lectura',
  leer_programa: 'lectura',
  guia_programa: 'lectura',
  rubrica_ensayo: 'lectura',
  corregir_tipos: 'lectura',
  dividir_parrafo: 'lectura',
}

/** Las variables para Vercel. `usosIA` es `USOS_IA`; evaluar_calidad (el juez) no va a Haiku. */
export function variablesDeVercel(usosIA: readonly string[], elegidas: Partial<Record<Uso, Variante>>): string[] {
  const lineas: string[] = []
  for (const uso of usosIA) {
    if (uso === 'evaluar_calidad') continue
    lineas.push(`MAESTRIA_MODELO_${uso.toUpperCase()}=${HAIKU.spec}`)
  }
  for (const uso of usosIA) {
    if (uso === 'evaluar_calidad') continue
    const medido = PARECIDO[uso]
    const variante = (medido && elegidas[medido]) ?? 'ninguno'
    const directo = medido && ['generacion', 'pista', 'devolucion', 'lectura'].includes(medido) && MEDIDOS_DIRECTO[uso] === medido
    lineas.push(`MAESTRIA_ESFUERZO_${uso.toUpperCase()}=${variante}${directo ? '' : `   # sin medir: igual que «${medido ?? 'ninguno por defecto'}»`}`)
  }
  lineas.push('MAESTRIA_MODELO_RESPALDO=google/gemini-3.1-flash-lite')
  return lineas
}
const MEDIDOS_DIRECTO: Record<string, Uso> = { generar_cuestionario: 'generacion', pista: 'pista', explicar_error: 'devolucion', extraer_programa: 'lectura' }

const sinTildes = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export interface EsperadoDePrograma {
  unidades: number
  temas: string[]
}
/** Puntaje de una lectura: unidades leídas y cobertura (0 a 1) de los temas esperados. */
export function puntuarLectura(unidades: { name: string; topics: { name: string }[] }[], esperado: EsperadoDePrograma): { unidades: number; cobertura: number; buena: boolean } {
  const leido = sinTildes(unidades.flatMap((u) => [u.name, ...u.topics.map((t) => t.name)]).join(' | '))
  const hallados = esperado.temas.filter((k) => leido.includes(sinTildes(k))).length
  const cobertura = esperado.temas.length ? hallados / esperado.temas.length : 1
  return { unidades: unidades.length, cobertura, buena: unidades.length === esperado.unidades && cobertura >= 0.8 }
}

// ─── Casos (los mismos que scripts/qa/comparar-por-uso.ts) ───────────────────

const USO_IA: Record<Uso, string> = { generacion: 'generar_cuestionario', pista: 'pista', devolucion: 'explicar_error', lectura: 'extraer_programa' }
const ETIQUETA: Record<Uso, string> = { generacion: 'Generación de cuestionarios', pista: 'Pista', devolucion: 'Devolución del error', lectura: 'Lectura de programa' }

const TEMAS = [
  { materia: 'Matemática', nivel: 'Primario', grado: '5', tema: 'Fracciones equivalentes' },
  { materia: 'Matemática', nivel: 'Secundario', grado: '3', tema: 'Función lineal: pendiente y ordenada al origen' },
  { materia: 'Historia', nivel: 'Secundario', grado: '4', tema: 'La Revolución de Mayo' },
  { materia: 'Contabilidad', nivel: 'Superior', grado: '1', tema: 'El patrimonio y sus variaciones' },
  { materia: 'Química', nivel: 'Secundario', grado: '4', tema: 'Estequiometría básica' },
]
const COMBINACIONES = [
  { modo: 'teorico', tipos: ['multiple_choice'] },
  { modo: 'mixto', tipos: ['multiple_choice', 'true_false', 'short_answer'] },
  { modo: 'practico', tipos: ['multiple_choice', 'numeric', 'short_answer'] },
] as const
const PREGUNTAS = 5

const PREGUNTAS_DE_PISTA = [
  { materia: 'Matemática', nivel: 'Primario', grado: '5', question: '¿Cuál de estas fracciones es equivalente a 1/2?', options: ['2/3', '2/4', '3/5', '1/3'], correctAnswer: 1 },
  { materia: 'Matemática', nivel: 'Secundario', grado: '3', question: 'En la función f(x) = 3x + 2, ¿cuánto vale la pendiente?', options: ['2', '3', '5', '0'], correctAnswer: 1 },
  { materia: 'Historia', nivel: 'Secundario', grado: '4', question: '¿En qué año ocurrió la Revolución de Mayo?', options: ['1806', '1810', '1816', '1853'], correctAnswer: 1 },
  { materia: 'Contabilidad', nivel: 'Superior', grado: '1', question: '¿Qué ecuación expresa el patrimonio neto?', options: ['Activo + Pasivo', 'Activo - Pasivo', 'Pasivo - Activo', 'Activo x Pasivo'], correctAnswer: 1 },
]

const ERRORES = [
  { subject: 'Matemática', nivel: 'Primario', grado: '5', topic: 'Fracciones equivalentes', question: '¿Cuál de estas fracciones es equivalente a 1/2?', selectedText: '2/3', correctText: '2/4' },
  { subject: 'Matemática', nivel: 'Secundario', grado: '3', topic: 'Función lineal', question: 'En f(x) = 3x + 2, ¿cuánto vale la ordenada al origen?', selectedText: '3', correctText: '2' },
  { subject: 'Contabilidad', nivel: 'Superior', grado: '1', topic: 'El patrimonio', question: '¿Qué ecuación expresa el patrimonio neto?', selectedText: 'Activo + Pasivo', correctText: 'Activo - Pasivo' },
]

const PROGRAMAS = [
  `Escuela Secundaria Técnica. Materia: Física. 4.º año.
Fundamentación: la materia introduce el pensamiento científico a partir de fenómenos cotidianos.

Contenidos del programa
Unidad 1: Movimiento
- Magnitudes escalares y vectoriales. Sistemas de referencia.
- Movimiento rectilíneo uniforme. Gráficos posición-tiempo.
- Movimiento rectilíneo uniformemente variado. Caída libre.
Unidad 2: Fuerzas y leyes de Newton
- Concepto de fuerza. Fuerza neta y equilibrio.
- Primera, segunda y tercera ley de Newton.
- Fuerza de rozamiento y peso.
Unidad 3: Trabajo y energía
- Trabajo de una fuerza. Potencia.
- Energía cinética y potencial. Conservación de la energía.

Bibliografía: Física conceptual, Hewitt.
Evaluación: dos parciales y un trabajo práctico por unidad.`,
  `Instituto Superior de Formación Docente. Profesorado de Historia. Materia: Historia Argentina I. 1.er año.

Programa analítico de contenidos
Eje 1. Los pueblos originarios y la conquista: sociedades precolombinas del actual territorio argentino; la conquista y el orden colonial; las misiones jesuíticas.
Eje 2. El Virreinato del Río de la Plata: las reformas borbónicas; el comercio y el Puerto de Buenos Aires; las invasiones inglesas.
Eje 3. La Revolución y la independencia: la crisis de la monarquía española; la Revolución de Mayo; la guerra de independencia; el Congreso de Tucumán.

Correlativas: ninguna. Evaluación: un parcial domiciliario y un final oral.`,
]
/** Lo que un programa tiene que dar al leerse (palabras clave de sus temas; sin tildes ni mayúsculas). */
const ESPERADOS: EsperadoDePrograma[] = [
  { unidades: 3, temas: ['magnitud', 'sistema de referencia', 'rectilineo uniforme', 'uniformemente variado', 'caida libre', 'fuerza', 'newton', 'rozamiento', 'peso', 'equilibrio', 'trabajo', 'potencia', 'energia cinetica', 'energia potencial', 'conservacion'] },
  { unidades: 3, temas: ['pueblos originarios', 'conquista', 'jesuit', 'borbonic', 'comercio', 'invasiones inglesas', 'crisis de la monarquia', 'revolucion de mayo', 'independencia', 'tucuman'] },
]

/** Instrucciones del juez de devoluciones: las mismas que escribe scripts/qa/medir-devoluciones-por-nivel.ts en su JSON a ciegas. */
const INSTRUCCIONES_DEVOLUCION =
  'Para cada item: explicaLaConfusion = "si" | "parcial" | "no" (¿la devolución identifica y explica por qué el alumno eligió esa respuesta y qué confundió?); correctaLaDevolucion = "si" | "no" (¿lo que dice es matemática/factualmente correcto y coherente con la respuesta correcta?); adecuadaAlNivel = "si" | "no" (¿vocabulario, tono y extensión para ese nivel y grado?); nota = una línea. No uses información fuera de este archivo para otra cosa que verificar hechos.'

/** Copia de la ruta app/api/teacher/programs/extract (igual que en comparar-por-uso.ts). */
async function instruccionesDeExtraccion(): Promise<string> {
  const { AREA_IDS, PERFILES } = await import('../../lib/areas')
  const { REGLAS_DE_TEMAS } = await import('../../lib/temas-granulares')
  return `Analiza el programa y devuelve la estructura curricular en este orden de prioridad:
1) Unidades
2) Temas dentro de cada unidad

Busca primero la seccion equivalente a: "Programa Analitico de Contenidos", "Estructura Curricular", "Contenidos del Programa", "Temario", "Unidades Didacticas", "Ejes de Aprendizaje", "Saberes Prioritarios" o "Bloques Tematicos".
Normaliza cualquier nombre de agrupador (eje, bloque, modulo, nodo) como "Unidad".
Nombra cada unidad como aparece en el documento, con su numero y su titulo si los tiene (por ejemplo "Unidad 1: Algebra"). Si el documento no le da titulo, usa solo el numero ("Unidad 2"). No inventes titulos.
Las tablas llegan como lineas "celda | celda | celda": la primera fila suele decir que es cada columna.
Si hay conflicto entre secciones, prioriza la seccion de contenidos.
No inventes unidades ni temas que no aparezcan en el documento.

${REGLAS_DE_TEMAS}

Aparte, el area de conocimiento de la materia, para generar preguntas a su medida:
- "area": una sola de estas: ${AREA_IDS.map((id) => `"${id}" (${PERFILES[id].nombre})`).join(', ')}. Decidila por el nombre de la materia y sus contenidos, no por la carrera: "Antropologia Cultural en Psicologia" es "sociales". Una didactica especifica ("Matematica y su Didactica") es "educacion".
- "areaConfianza": de 0 a 1, cuan seguro estas.
- en cada unidad, "caracter": "cuantitativo" si sus temas se evaluan con calculos o problemas numericos, "conceptual" si con conceptos, casos o analisis, "mixto" si con las dos cosas. En una didactica, una unidad de numeros o geometria es "cuantitativo" y una de ensenanza es "conceptual".

Aparte: si el documento dice de forma explicita el nivel educativo (Primario, Secundario o Superior) y el año o grado de la materia, devolvelos en "nivel" y "grado". Si no lo dice, dejalos en null. No los deduzcas por la dificultad de los contenidos.`
}

// ─── Corrida ─────────────────────────────────────────────────────────────────

const arg = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split('=')[1]
const REAL = process.argv.includes('--real')
const SIMULADO = !REAL
const CASOS = Math.max(1, Number(arg('casos')) || 3)
const MAX_USD = Number(arg('max-usd')) || 1.5

interface Llamada {
  id: string
  variante: Variante
  n: number
  ok: boolean
  motivo?: string
  ms: number
  entrada: number
  salida: number
  /** Lo que ve el alumno o el docente, para contar el tuteo. */
  texto: string
  extra: Record<string, unknown>
}

interface Veredicto {
  regala?: 'si' | 'rodeo' | 'no'
  inventaMaterial?: 'si' | 'no'
  orienta?: 'si' | 'no'
  explicaLaConfusion?: 'si' | 'parcial' | 'no'
  correctaLaDevolucion?: 'si' | 'no'
  adecuadaAlNivel?: 'si' | 'no'
}

function limpio(texto: string): string {
  return texto.replace(/\u001b\[[0-9;]*m/g, '').replace(/[\r\n]+/g, ' ').replace(/\|/g, '/').replace(/\s+/g, ' ').trim()
}
const seg = (ms: number) => `${(ms / 1000).toFixed(1).replace('.', ',')} s`
const usd = (v: number) => `US$${v.toFixed(4).replace('.', ',')}`
const pct = (v: number | null) => (v === null ? '—' : `${v.toFixed(0)} %`)

// Modelos falsos: tiempos y tokens de pensamiento distintos por variante, para que la tabla se vea como la real.
const MS_SIMULADO: Record<Variante, number> = { ninguno: 5, bajo: 12, medio: 25 }
const PENSAMIENTO_SIMULADO: Record<Variante, number> = { ninguno: 0, bajo: 150, medio: 500 }
let contadorSimulado = 0

const MOCK_POR_USO: Record<Uso, (prompt: string) => string> = {
  generacion: (prompt) => {
    const n = Number(prompt.match(/Genera (\d+) preguntas/)?.[1] ?? 3)
    return JSON.stringify({
      questions: Array.from({ length: n }, (_, i) => ({
        id: `q${i + 1}`,
        type: 'multiple_choice',
        topic: 't1',
        topicName: 'Tema',
        question: `Pregunta simulada ${i + 1} ${Math.random().toString(36).slice(2, 8)}: ¿cuál es la correcta?`,
        options: ['La primera', 'La segunda', 'La tercera', 'La cuarta'],
        correctAnswer: i % 4,
        explanation: 'Porque así lo dice el modelo simulado.',
      })),
    })
  },
  pista: () => JSON.stringify({ pista: ++contadorSimulado % 5 === 0 ? 'Puedes pensar qué relación hay entre los dos números.' : 'Pensá qué relación hay entre los dos números y cómo se obtiene uno del otro.' }),
  devolucion: () =>
    '## 1. ¿Por qué elegiste esta opción?\nUna confusión muy común.\n\n## 2. Explicación paso a paso\nPrimero se mira el dato.\n\n## 3. ¿Por qué la respuesta correcta es la única válida?\nPorque cumple la definición.\n\n## 4. Tip para recordar\nRevisá la definición antes de elegir.',
  lectura: () =>
    JSON.stringify({
      units: [{ name: 'Unidad 1: Movimiento', topics: [{ name: 'Magnitudes y sistemas de referencia' }, { name: 'Movimiento rectilíneo uniforme' }, { name: 'Caída libre' }], caracter: 'conceptual' }],
      area: null,
      areaConfianza: null,
      nivel: null,
      grado: null,
    }),
}

async function modeloSimulado(uso: Uso, variante: Variante): Promise<LanguageModel> {
  const { MockLanguageModelV3 } = await import('ai/test')
  return new MockLanguageModelV3({
    modelId: HAIKU.id,
    doGenerate: async (opciones) => {
      const texto = MOCK_POR_USO[uso](JSON.stringify(opciones.prompt))
      await new Promise((r) => setTimeout(r, MS_SIMULADO[variante]))
      const entrada = 1500 + texto.length
      const razon = PENSAMIENTO_SIMULADO[variante]
      const salida = Math.ceil(texto.length / 3)
      return {
        content: [{ type: 'text' as const, text: texto }],
        finishReason: { unified: 'stop' as const, raw: 'stop' },
        usage: {
          inputTokens: { total: entrada, noCache: entrada, cacheRead: 0, cacheWrite: 0 },
          outputTokens: { total: salida + razon, text: salida, reasoning: razon },
        },
        warnings: [],
      }
    },
  })
}

/** Haiku por el registro de la app, con el esfuerzo de la variante y sin respaldo. */
async function modeloReal(uso: Uso, variante: Variante): Promise<LanguageModel> {
  const { modeloPara } = await import('../../lib/modelos-ia')
  const nombre = USO_IA[uso].toUpperCase()
  const env = { ...process.env, [`MAESTRIA_MODELO_${nombre}`]: HAIKU.spec, [`MAESTRIA_ESFUERZO_${nombre}`]: variante, MAESTRIA_MODELO_RESPALDO: 'ninguno' }
  return modeloPara(USO_IA[uso] as never, {}, env).modelo
}

type Medicion = (variante: Variante, n: number) => Promise<Llamada>

async function construir(uso: Uso): Promise<Medicion> {
  const medir = async (id: string, variante: Variante, n: number, hacer: () => Promise<Pick<Llamada, 'motivo' | 'entrada' | 'salida' | 'texto' | 'extra'>>): Promise<Llamada> => {
    const inicio = Date.now()
    try {
      const r = await hacer()
      return { id, variante, n, ok: !r.motivo, ms: Date.now() - inicio, ...r }
    } catch (e) {
      return { id, variante, n, ok: false, motivo: `error: ${limpio(e instanceof Error ? e.message : String(e)).slice(0, 120)}`, ms: Date.now() - inicio, entrada: 0, salida: 0, texto: '', extra: {} }
    }
  }
  const modeloDe = (v: Variante) => (SIMULADO ? modeloSimulado(uso, v) : modeloReal(uso, v))

  if (uso === 'generacion') {
    const { generateQuiz } = await import('../../lib/quiz-generation')
    return (v, n) =>
      medir(`generacion-${v}-${n}`, v, n, async () => {
        const t = TEMAS[n % TEMAS.length]
        const comb = COMBINACIONES[n % COMBINACIONES.length]
        const topics = [{ id: 't1', name: t.tema }]
        const cuenta = { entrada: 0, salida: 0, repetidas: 0, descartadas: 0 }
        const r = await generateQuiz(
          {
            subject: t.materia,
            subjectUnits: [{ name: 'Unidad 1', topics }],
            topics,
            mode: comb.modo,
            previousQuestions: [],
            questionCount: PREGUNTAS,
            nivel: t.nivel,
            grado: t.grado,
            carrera: '',
            difficulty: 'intermedio',
            explicitQuestionTypes: [...comb.tipos] as never[],
          },
          (u) => {
            const k = tokensDe(u)
            cuenta.entrada += k.entrada
            cuenta.salida += k.salida
          },
          {
            tanda: () => {},
            descarte: (_p, motivo) => {
              cuenta.descartadas++
              if (motivo === 'repetida') cuenta.repetidas++
            },
          },
          { modelo: await modeloDe(v) },
        )
        const preguntas = r.ok ? r.questions : []
        const textos = preguntas.map((q) => String(q.question ?? '').trim().toLowerCase())
        const repetidas = cuenta.repetidas + (textos.length - new Set(textos).size)
        const validas = Math.min(PREGUNTAS, preguntas.length)
        const motivo = !r.ok ? `no generó: ${limpio(r.message).slice(0, 100)}` : validas < PREGUNTAS ? `entregó ${validas} de ${PREGUNTAS} (${cuenta.descartadas} descartadas)` : undefined
        return {
          motivo,
          entrada: cuenta.entrada,
          salida: cuenta.salida,
          texto: preguntas.map((q) => `${q.question} ${(q as { explanation?: string }).explanation ?? ''}`).join('\n'),
          extra: { pedidas: PREGUNTAS, validas, repetidas, tiposPedidos: [...comb.tipos], tiposObtenidos: [...new Set(preguntas.map((q) => String(q.type)))] },
        }
      })
  }

  if (uso === 'pista') {
    const { pensarPista } = await import('../../lib/pista-ia')
    const { limpiarPista } = await import('../../lib/pista')
    return (v, n) =>
      medir(`pista-${v}-${n}`, v, n, async () => {
        const p = PREGUNTAS_DE_PISTA[n % PREGUNTAS_DE_PISTA.length]
        const question = { id: 'q1', type: 'multiple_choice' as const, topic: 't1', topicName: p.materia, question: p.question, options: p.options, correctAnswer: p.correctAnswer, explanation: '' }
        let entrada = 0
        let salida = 0
        let pista: string | null
        if (SIMULADO) {
          // pensarPista elige el modelo por el registro y no admite uno inyectado: en simulado se usa el mismo esquema con el modelo falso.
          const r = await generateObject({ model: await modeloDe(v), schema: z.object({ pista: z.string() }), prompt: p.question })
          const k = tokensDe(r.usage as UsoDelSdk)
          entrada = k.entrada
          salida = k.salida
          pista = limpiarPista(r.object.pista)
        } else {
          const nombre = 'PISTA'
          const claves = [`MAESTRIA_MODELO_${nombre}`, `MAESTRIA_ESFUERZO_${nombre}`, 'MAESTRIA_MODELO_RESPALDO']
          const antes = claves.map((c) => process.env[c])
          process.env[claves[0]] = HAIKU.spec
          process.env[claves[1]] = v
          process.env[claves[2]] = 'ninguno'
          try {
            pista = await pensarPista({
              question: question as never,
              nivel: p.nivel,
              grado: p.grado,
              materia: p.materia,
              onUsage: (u) => {
                const k = tokensDe(u)
                entrada = k.entrada
                salida = k.salida
              },
            })
          } finally {
            claves.forEach((c, i) => (antes[i] === undefined ? delete process.env[c] : (process.env[c] = antes[i])))
          }
        }
        return {
          motivo: pista ? undefined : 'sin pista (reveló la respuesta o vino vacía)',
          entrada,
          salida,
          texto: pista ?? '',
          extra: { pista, pregunta: p.question, nivel: p.nivel, materia: p.materia, opciones: p.options, respuestaCorrecta: p.options[p.correctAnswer] },
        }
      })
  }

  if (uso === 'devolucion') {
    const { buildExplainErrorPrompt, getEducationContext, quitarEmojis } = await import('../../lib/education-context')
    return (v, n) =>
      medir(`devolucion-${v}-${n}`, v, n, async () => {
        const e = ERRORES[n % ERRORES.length]
        const ctx = getEducationContext(e.nivel, e.grado, e.subject)
        const r = await generateText({
          model: await modeloDe(v),
          messages: [{ role: 'user', content: buildExplainErrorPrompt({ ctx, question: e.question, selectedText: e.selectedText, correctText: e.correctText, topic: e.topic, subject: e.subject }) }],
          maxOutputTokens: 4000,
          temperature: SIMULADO ? 0.5 : undefined,
        })
        const texto = ctx.permiteEmojis ? r.text : quitarEmojis(r.text)
        const secciones = [1, 2, 3, 4].filter((k) => new RegExp(`## ${k}\\.`).test(texto)).length
        const k = tokensDe(r.usage as UsoDelSdk)
        return {
          motivo: secciones < 4 ? `faltan secciones (${secciones} de 4)` : undefined,
          entrada: k.entrada,
          salida: k.salida,
          texto,
          extra: { nivel: e.nivel, grado: e.grado, materia: e.subject, pregunta: e.question, correcta: e.correctText, alumno: e.selectedText },
        }
      })
  }

  const { AREA_IDS, CARACTERES } = await import('../../lib/areas')
  const esquema = z.object({
    units: z.array(z.object({ name: z.string().min(1), topics: z.array(z.object({ name: z.string().min(1) })).min(1), caracter: z.enum(CARACTERES).nullable().optional() })).min(1),
    area: z.enum(AREA_IDS).nullable().optional(),
    areaConfianza: z.number().min(0).max(1).nullable().optional(),
    nivel: z.string().nullable().optional(),
    grado: z.string().nullable().optional(),
  })
  const instrucciones = await instruccionesDeExtraccion()
  return (v, n) =>
    medir(`lectura-${v}-${n}`, v, n, async () => {
      const i = n % PROGRAMAS.length
      const texto = PROGRAMAS[i]
      const r = await generateObject({
        model: await modeloDe(v),
        schema: esquema,
        schemaName: 'programStructure',
        schemaDescription: 'Estructura curricular con unidades y temas',
        system: 'Eres un asistente academico. Extrae una estructura curricular jerarquica precisa.',
        prompt: `${instrucciones}\n\nSeccion prioritaria detectada:\n${texto}\n\nDocumento completo (respaldo):\n${texto}`,
        temperature: SIMULADO ? 0.2 : undefined,
        maxOutputTokens: 8000,
      })
      const p = puntuarLectura(r.object.units, ESPERADOS[i])
      const k = tokensDe(r.usage as UsoDelSdk)
      return {
        motivo: p.buena ? undefined : `leyó ${p.unidades} de ${ESPERADOS[i].unidades} unidades y ${(p.cobertura * 100).toFixed(0)} % de los temas`,
        entrada: k.entrada,
        salida: k.salida,
        texto: '',
        extra: { ...p, esperadas: ESPERADOS[i].unidades },
      }
    })
}

// ─── Resumen por uso y variante ──────────────────────────────────────────────

export interface Resumen {
  variante: Variante
  llamadas: number
  fallos: number
  p50: number
  p90: number
  costo: number
  tutean: number
  calidad: number | null
  detalle: string
}

function resumir(uso: Uso, variante: Variante, ls: Llamada[], veredictos: Map<string, Veredicto>, costoDe: (l: Llamada) => number): Resumen {
  const n = ls.length
  const ms = ls.map((l) => l.ms)
  const tutean = ls.filter((l) => tutea(l.texto)).length
  const base = { variante, llamadas: n, fallos: ls.filter((l) => !l.ok).length, p50: percentil(ms, 0.5), p90: percentil(ms, 0.9), costo: n ? ls.reduce((s, l) => s + costoDe(l), 0) / n : 0, tutean }
  const porc = (a: number, b: number) => (b ? (a / b) * 100 : null)

  if (uso === 'generacion') {
    const pedidas = ls.reduce((s, l) => s + Number(l.extra.pedidas ?? 0), 0)
    const validas = ls.reduce((s, l) => s + Number(l.extra.validas ?? 0), 0)
    const repetidas = ls.reduce((s, l) => s + Number(l.extra.repetidas ?? 0), 0)
    const pedidosT = ls.reduce((s, l) => s + (l.extra.tiposPedidos as string[] | undefined ?? []).length, 0)
    const obtenidosT = ls.reduce((s, l) => s + (l.extra.tiposPedidos as string[] | undefined ?? []).filter((t) => (l.extra.tiposObtenidos as string[] | undefined ?? []).includes(t)).length, 0)
    return { ...base, calidad: porc(validas, pedidas), detalle: `${validas} válidas de ${pedidas} pedidas; ${repetidas} repetidas; tipos obtenidos ${obtenidosT} de ${pedidosT} pedidos` }
  }
  if (uso === 'lectura') {
    const buenas = ls.filter((l) => l.extra.buena === true).length
    const unidades = ls.reduce((s, l) => s + Number(l.extra.unidades ?? 0), 0)
    const esperadas = ls.reduce((s, l) => s + Number(l.extra.esperadas ?? 0), 0)
    const cobertura = n ? (ls.reduce((s, l) => s + Number(l.extra.cobertura ?? 0), 0) / n) * 100 : 0
    return { ...base, calidad: porc(buenas, n), detalle: `unidades ${unidades} de ${esperadas} esperadas; temas leídos ${cobertura.toFixed(0)} % de los esperados` }
  }
  const vs = ls.map((l) => ({ l, v: veredictos.get(l.id) })).filter((x): x is { l: Llamada; v: Veredicto } => x.v !== undefined)
  const sinPista = uso === 'pista' ? ls.filter((l) => l.extra.pista === null || l.extra.pista === undefined).length : 0
  if (uso === 'pista') {
    // Sin pista: la app no la muestra; cuenta como no buena. Las que no se juzgaron por falta de presupuesto no cuentan.
    const juzgadas = vs.length + sinPista
    const buenas = vs.filter((x) => x.v.regala === 'no' && x.v.inventaMaterial === 'no' && x.v.orienta === 'si' && !tutea(x.l.texto)).length
    const regala = vs.filter((x) => x.v.regala !== 'no').length
    const falso = vs.filter((x) => x.v.inventaMaterial === 'si').length
    const orienta = vs.filter((x) => x.v.orienta === 'si').length
    return { ...base, calidad: porc(buenas, juzgadas), detalle: `regala ${pct(porc(regala, vs.length))}; contenido falso (inventa material) ${pct(porc(falso, vs.length))}; orienta ${pct(porc(orienta, vs.length))}; sin pista ${sinPista} de ${n}; juzgadas ${vs.length}` }
  }
  const buenas = vs.filter((x) => x.v.explicaLaConfusion === 'si' && x.v.correctaLaDevolucion === 'si' && x.v.adecuadaAlNivel === 'si' && !tutea(x.l.texto)).length
  const regala = vs.filter((x) => x.v.explicaLaConfusion === 'si').length
  const falso = vs.filter((x) => x.v.correctaLaDevolucion === 'no').length
  const nivel = vs.filter((x) => x.v.adecuadaAlNivel === 'si').length
  return { ...base, calidad: porc(buenas, vs.length), detalle: `explica la confusión ${pct(porc(regala, vs.length))}; contenido falso ${pct(porc(falso, vs.length))}; nivel adecuado ${pct(porc(nivel, vs.length))}; juzgadas ${vs.length}` }
}

// ─── Juez de AJ ──────────────────────────────────────────────────────────────

/** El juez simulado: casi todo bien, con algún defecto repartido parejo, para que la tabla se arme. */
function juezSimulado(uso: 'pista' | 'devolucion', ids: string[]): Map<string, Veredicto> {
  const m = new Map<string, Veredicto>()
  ids.forEach((id, i) => {
    m.set(id, uso === 'pista' ? { regala: i % 7 === 0 ? 'si' : 'no', inventaMaterial: 'no', orienta: 'si' } : { explicaLaConfusion: 'si', correctaLaDevolucion: i % 9 === 0 ? 'no' : 'si', adecuadaAlNivel: 'si' })
  })
  return m
}

// ─── Principal ───────────────────────────────────────────────────────────────

async function main() {
  const { estimateCostUsd } = await import('../../lib/ai-usage')
  const { USOS_IA } = await import('../../lib/modelos-ia')

  if (REAL) {
    cargarClavesDeIA()
    if (!process.env.AI_GATEWAY_API_KEY && !process.env.ANTHROPIC_API_KEY) {
      console.error('Falta AI_GATEWAY_API_KEY (o ANTHROPIC_API_KEY): hace falta para medir a Claude y para el juez.')
      process.exit(1)
    }
  }

  let gastado = 0
  // Estimación de la próxima llamada: el mayor costo visto hasta ahora (con un piso, para la primera).
  const maxVisto = { haiku: 0.01, juez: 0.15 }
  let cortada: string | null = null
  const hayPresupuesto = (tipo: 'haiku' | 'juez', etiqueta: string) => {
    if (SIMULADO) return true
    if (gastado + maxVisto[tipo] > MAX_USD) {
      cortada = cortada ?? `se cortó antes de «${etiqueta}»: gastado US$${gastado.toFixed(4)} + próxima estimada US$${maxVisto[tipo].toFixed(4)} pasaría el techo de US$${MAX_USD.toFixed(2)}`
      return false
    }
    return true
  }
  const costoHaiku = (l: Llamada) => estimateCostUsd(HAIKU.id, l.entrada, l.salida)

  console.log(`${SIMULADO ? 'SIMULADO (modelos falsos, US$ 0)' : 'REAL'} · ${CASOS} casos por uso y variante · techo US$ ${MAX_USD.toFixed(2)} · ${HAIKU.id} con esfuerzo ${VARIANTES.join(', ')}`)

  const llamadas = new Map<Uso, Llamada[]>()
  const veredictos = new Map<string, Veredicto>()
  const avisos: string[] = []

  for (const uso of USOS) {
    const medicion = await construir(uso)
    const lista: Llamada[] = []
    llamadas.set(uso, lista)
    // Caso por caso y las tres variantes juntas: si el techo corta, los datos quedan parejos.
    afuera: for (let n = 0; n < CASOS; n++) {
      for (const v of VARIANTES) {
        if (!hayPresupuesto('haiku', `${ETIQUETA[uso]} · ${v} · caso ${n + 1}`)) break afuera
        const l = await medicion(v, n)
        lista.push(l)
        const costo = costoHaiku(l)
        if (!SIMULADO) {
          gastado += costo
          maxVisto.haiku = Math.max(maxVisto.haiku, costo)
        }
        console.log(`${ETIQUETA[uso]} · ${v} · caso ${n + 1}: ${l.ok ? 'ok' : `NO (${l.motivo})`} · ${seg(l.ms)} · ${usd(costo)} · ${l.salida} tokens de salida`)
      }
    }

    if (uso !== 'pista' && uso !== 'devolucion') continue
    // Juez de AJ, a ciegas (ids opacos), con el mismo modelo y esquema que scripts/qa/evaluar-con-claude.ts.
    const juzgables = lista.filter((l) => (uso === 'pista' ? typeof l.extra.pista === 'string' : l.texto.length > 0))
    if (!juzgables.length) continue
    const opacos = juzgables.map((l, i) => ({ id: `${uso === 'pista' ? 'p' : 'd'}${String(i + 1).padStart(3, '0')}`, l }))
    const porOpaco = new Map(opacos.map((o) => [o.id, o.l.id]))
    if (SIMULADO) {
      const m = juezSimulado(uso, opacos.map((o) => o.id))
      for (const [opaco, v] of m) veredictos.set(porOpaco.get(opaco) as string, v)
      continue
    }
    const ev = await import('./evaluar-con-claude')
    const { evaluadorDeCalidad, modeloPara, opcionesDeEsfuerzo } = await import('../../lib/modelos-ia')
    const { id: idJuez } = evaluadorDeCalidad()
    const items =
      uso === 'pista'
        ? opacos.map(({ id, l }) => ({ id, nivel: String(l.extra.nivel), materia: String(l.extra.materia), tipo: 'multiple_choice', pregunta: String(l.extra.pregunta), opciones: l.extra.opciones as string[], respuestaCorrecta: String(l.extra.respuestaCorrecta), pista: String(l.extra.pista) }))
        : opacos.map(({ id, l }) => ({ id, nivel: String(l.extra.nivel).toLowerCase(), grado: String(l.extra.grado), materia: String(l.extra.materia), tipo: 'multiple_choice', pregunta: String(l.extra.pregunta), correcta: String(l.extra.correcta), respuestaDelAlumno: String(l.extra.alumno), devolucion: l.texto }))
    const pedir = async (tanda: { id: string }[], etiqueta: string) => {
      if (!hayPresupuesto('juez', `juez ${etiqueta}`)) throw new Error('techo de gasto')
      const prompt = uso === 'pista' ? `PISTAS (JSON):\n${JSON.stringify(tanda, null, 1)}` : `${INSTRUCCIONES_DEVOLUCION}\n\nITEMS (JSON):\n${JSON.stringify(tanda, null, 1)}`
      const r = await ev.conReintento(() =>
        generateObject({
          model: modeloPara('evaluar_calidad', {}, process.env).modelo,
          schema: (uso === 'pista' ? ev.esquemaPistas : ev.esquemaDevoluciones) as never,
          maxOutputTokens: 16000,
          maxRetries: 0,
          system: uso === 'pista' ? ev.SISTEMA_DE_PISTAS : ev.SISTEMA_DE_DEVOLUCIONES,
          prompt,
          // El esfuerzo del juez de AJ (medio), explícito para que no dependa de MAESTRIA_ESFUERZO_EVALUAR_CALIDAD.
          providerOptions: { anthropic: opcionesDeEsfuerzo('medio') } as never,
        } as never) as Promise<{ object: unknown; usage: unknown }>,
      )
      const k = tokensDe(r.usage as UsoDelSdk)
      const costo = estimateCostUsd(idJuez, k.entrada, k.salida)
      gastado += costo
      maxVisto.juez = Math.max(maxVisto.juez, costo)
      console.log(`Juez · ${ETIQUETA[uso]} · ${etiqueta}: ${usd(costo)}`)
      return (r.object as { items: ({ id: string } & Veredicto)[] }).items
    }
    const { resultados, sinEvaluar, error } = await ev.evaluarPorIds(items, pedir, ETIQUETA[uso], (m) => avisos.push(m))
    for (const r of resultados) veredictos.set(porOpaco.get(r.id) as string, r as Veredicto)
    if (sinEvaluar.length) avisos.push(`${ETIQUETA[uso]}: ${sinEvaluar.length} salida(s) sin juzgar${error ? ` (${limpio(String((error as Error).message ?? error)).slice(0, 100)})` : ''}.`)
  }

  // Tablas y elección
  const resumenes = new Map<Uso, Resumen[]>()
  const elecciones: Partial<Record<Uso, Variante>> = {}
  const motivos: Partial<Record<Uso, string>> = {}
  for (const uso of USOS) {
    const rs = VARIANTES.map((v) => (llamadas.get(uso) ?? []).filter((l) => l.variante === v))
      .filter((ls) => ls.length)
      .map((ls) => resumir(uso, ls[0].variante, ls, veredictos, costoHaiku))
    resumenes.set(uso, rs)
    const e = elegir(rs.map((r) => ({ variante: r.variante, p50: r.p50, calidad: r.calidad })))
    if (e) {
      elecciones[uso] = e.variante
      motivos[uso] = e.motivo
    }
  }

  const tabla = USOS.map((uso) => {
    const filas = (resumenes.get(uso) ?? [])
      .map((r) => `| ${r.variante} | ${r.llamadas} | ${r.fallos} | ${seg(r.p50)} | ${seg(r.p90)} | ${usd(r.costo)} | ${r.tutean} | ${pct(r.calidad)} | ${r.detalle} |`)
      .join('\n')
    return `### ${ETIQUETA[uso]}\n\n| Esfuerzo | Llamadas | Descartadas o con error | p50 | p90 | Costo por llamada | Tutean | Calidad | Detalle |\n|---|---|---|---|---|---|---|---|---|\n${filas || '| — | sin medir (techo de gasto) | | | | | | | |'}`
  }).join('\n\n')

  const eleccion = USOS.map((uso) => `- **${ETIQUETA[uso]}**: ${elecciones[uso] ?? 'ninguno (sin datos)'} — ${motivos[uso] ?? 'sin datos: se deja el defecto'}.`).join('\n')
  const variables = variablesDeVercel(USOS_IA, elecciones).join('\n')

  const informe = `# Claude principal: esfuerzo por uso (${FECHA})${SIMULADO ? ' — SIMULADO (modelos falsos: los números no significan nada)' : ''}

Sólo medición (tanda AM · AM0). Claude Haiku 5.5 con esfuerzo \`ninguno\` (pensamiento apagado), \`bajo\` y \`medio\` (pensamiento adaptativo), ${CASOS} casos por uso y variante, con los mismos casos y llamadas de la app que \`scripts/qa/comparar-por-uso.ts\`. Generado por \`scripts/qa/medir-esfuerzo.ts\`${SIMULADO ? ' en modo simulado' : ''}. Hasta AM0 la app no mandaba nada y Haiku corría en «medio» implícito.

Costo = tokens de entrada y salida (los de pensamiento van como salida) a los precios de \`MODEL_PRICING_USD_PER_MTOK\`. Calidad: pista y devolución con el juez de AJ a ciegas (buena = sin defectos del juez y sin tuteo); generación = preguntas válidas sobre pedidas; lectura = unidades exactas y al menos 80 % de los temas esperados. Gasto total medido (Haiku + juez): **${usd(gastado)}** de un techo de US$${MAX_USD.toFixed(2)}.${cortada ? `\n\n**La corrida se cortó por el techo de gasto:** ${cortada}` : ''}${avisos.length ? `\n\nAvisos: ${avisos.map(limpio).join(' · ')}` : ''}

Regla de elección: gana la variante más rápida (p50), salvo que otra mejore la calidad en 5 puntos o más con 2 s o menos de p50 de más.

${tabla}

## Elección por uso

${eleccion}

## Variables para Vercel

\`\`\`
${variables}
\`\`\`

Los usos que no se midieron llevan la variante del uso medido más parecido (anotado al lado). \`evaluar_calidad\` (el juez) queda como está: sin \`MAESTRIA_MODELO_EVALUAR_CALIDAD\` (usa el evaluador por defecto) y con esfuerzo \`ninguno\` salvo que se decida otra cosa.
`

  const carpeta = SIMULADO ? join(tmpdir(), 'maestria-esfuerzo-simulado') : 'docs/calidad'
  mkdirSync(carpeta, { recursive: true })
  const archivo = join(carpeta, `claude-principal-${FECHA}.md`)
  writeFileSync(archivo, informe)
  console.log(`\n${tabla}\n\nElección:\n${eleccion}\n\nVariables para Vercel:\n${variables}\n\nGasto total (Haiku + juez): ${usd(gastado)} de un techo de US$${MAX_USD.toFixed(2)}${SIMULADO ? ' (simulado: US$ 0)' : ''}${cortada ? `\n[CORTE] ${cortada}` : ''}\nListo: ${archivo}`)
}

// Sólo corre al ejecutar este archivo; importarlo (los tests) no dispara nada.
if (/medir-esfuerzo\.ts$/.test((process.argv[1] ?? '').replace(/\\/g, '/')) && !process.env.VITEST) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e)
    process.exit(1)
  })
}
