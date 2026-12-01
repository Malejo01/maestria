/**
 * Tanda AH · AH4 — Medir para decidir, POR USO. Sólo medición: no cambia ningún
 * modelo por defecto ni escribe en la base (no toca ai_usage_log).
 *
 * Para cada uso (generación de cuestionarios, pista, devolución del error,
 * lectura de programa) mide el modelo de hoy (AI_MODEL) contra Claude Haiku
 * 5.5 (y Sonnet 5.5 con --con-sonnet) con los mismos prompts que arma la app:
 *   - generación: `generateQuiz` (modelo inyectado);
 *   - pista: `pensarPista` (elige el modelo por MAESTRIA_MODELO_PISTA, que acá
 *     se fija proceso adentro, sin respaldo);
 *   - devolución: `buildExplainErrorPrompt` con la misma llamada de
 *     app/api/explain-error/route.ts;
 *   - lectura de programa: las instrucciones, el esquema y la llamada de
 *     app/api/teacher/programs/extract/route.ts (copiados acá porque esa ruta
 *     no exporta nada; si cambian allá, actualizar `INSTRUCCIONES_EXTRACCION`)
 *     sobre dos programas cortos de texto embebidos.
 *
 *   npx tsx scripts/qa/comparar-por-uso.ts                 (= --simulado: modelos falsos, US$ 0)
 *   npx tsx scripts/qa/comparar-por-uso.ts --real --casos=3 --max-usd=0.4 [--con-sonnet]
 *
 * Lee .env.local (GOOGLE_GENERATIVE_AI_API_KEY, AI_GATEWAY_API_KEY) sin imprimir nada.
 * --real llama de verdad y cuesta plata: lo corre el lead. Con --simulado la
 * tabla va al directorio temporal del sistema; con --real, a docs/calidad/.
 */
import { config } from 'dotenv'
import { mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { generateObject, generateText, type LanguageModel } from 'ai'
import { z } from 'zod'

config({ path: '.env.local', quiet: true })

const arg = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split('=')[1]
const REAL = process.argv.includes('--real')
const SIMULADO = !REAL
const CON_SONNET = process.argv.includes('--con-sonnet')
const CASOS = Math.max(1, Number(arg('casos')) || 3)
const MAX_USD = Number(arg('max-usd')) || 0.4

const USOS = ['generacion', 'pista', 'devolucion', 'lectura'] as const
type Uso = (typeof USOS)[number]
const USO_IA: Record<Uso, string> = {
  generacion: 'generar_cuestionario',
  pista: 'pista',
  devolucion: 'explicar_error',
  lectura: 'extraer_programa',
}
const ETIQUETA: Record<Uso, string> = {
  generacion: 'Generación de cuestionarios',
  pista: 'Pista',
  devolucion: 'Devolución del error',
  lectura: 'Lectura de programa',
}

interface Candidato {
  /** `proveedor/modelo` del catálogo de lib/modelos-ia.ts. */
  spec: string
  /** Id sin prefijo: la clave de precios. */
  id: string
}

interface Resultado {
  ok: boolean
  /** Motivo si no funcionó o se descartó. */
  motivo?: string
  ms: number
  entrada: number
  salida: number
}

// ─── Casos (los mismos para todos los modelos) ───────────────────────────────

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

/** Copia de la ruta app/api/teacher/programs/extract (instruccionesDeExtraccion). */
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

// ─── Modelos ─────────────────────────────────────────────────────────────────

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
  pista: () => JSON.stringify({ pista: 'Pensá qué relación hay entre los dos números y cómo se obtiene uno del otro.' }),
  devolucion: () =>
    '## 1. ¿Por qué elegiste esta opción?\nUna confusión muy común.\n\n## 2. Explicación paso a paso\nPrimero se mira el dato.\n\n## 3. ¿Por qué la respuesta correcta es la única válida?\nPorque cumple la definición.\n\n## 4. Tip para recordar\nRevisá la definición antes de elegir.',
  lectura: () =>
    JSON.stringify({
      units: [{ name: 'Unidad 1: Simulada', topics: [{ name: 'Tema A' }, { name: 'Tema B' }, { name: 'Tema C' }], caracter: 'conceptual' }],
      area: null,
      areaConfianza: null,
      nivel: null,
      grado: null,
    }),
}

async function modeloSimulado(uso: Uso, id: string): Promise<LanguageModel> {
  const { MockLanguageModelV3 } = await import('ai/test')
  return new MockLanguageModelV3({
    modelId: id,
    doGenerate: async (opciones) => {
      const texto = MOCK_POR_USO[uso](JSON.stringify(opciones.prompt))
      // Tiempos y tokens distintos por modelo, para que la tabla se vea como la real.
      await new Promise((r) => setTimeout(r, id.includes('sonnet') ? 30 : id.includes('haiku') ? 15 : 5))
      const entrada = 1500 + texto.length
      const salida = Math.ceil(texto.length / 3)
      return {
        content: [{ type: 'text' as const, text: texto }],
        finishReason: { unified: 'stop' as const, raw: 'stop' },
        usage: {
          inputTokens: { total: entrada, noCache: entrada, cacheRead: 0, cacheWrite: 0 },
          outputTokens: { total: salida, text: salida, reasoning: 0 },
        },
        warnings: [],
      }
    },
  })
}

/** El modelo por el registro de la app, sin respaldo (se mide a ese modelo y a nadie más). */
async function modeloReal(uso: Uso, spec: string): Promise<LanguageModel> {
  const { modeloPara } = await import('../../lib/modelos-ia')
  const variable = `MAESTRIA_MODELO_${USO_IA[uso].toUpperCase()}`
  return modeloPara(USO_IA[uso] as never, {}, { ...process.env, [variable]: spec, MAESTRIA_MODELO_RESPALDO: 'ninguno' }).modelo
}

/** Sin colores ANSI ni saltos de línea: el motivo va en una celda de tabla Markdown. */
function limpio(texto: string): string {
  return texto
    .replace(/\u001b\[[0-9;]*m/g, '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\|/g, '/')
    .replace(/\s+/g, ' ')
    .trim()
}

const SIN_CLAVE = 'sin clave válida de Claude (AI Gateway rechazó la clave)'
const esFalloDeClave = (motivo?: string) => !!motivo && /unauthenticated|invalid api key|AI Gateway.*(auth|key)/i.test(motivo)

// ─── Estadística ─────────────────────────────────────────────────────────────

function percentil(xs: number[], p: number): number {
  if (!xs.length) return 0
  const o = [...xs].sort((a, b) => a - b)
  return o[Math.min(o.length - 1, Math.floor(o.length * p))]
}
const seg = (ms: number) => `${(ms / 1000).toFixed(1).replace('.', ',')} s`
const usd = (v: number) => `US$${v.toFixed(4).replace('.', ',')}`

// ─── Cada uso ────────────────────────────────────────────────────────────────

type Medicion = (c: Candidato, n: number) => Promise<Resultado>

async function construir(uso: Uso): Promise<Medicion> {
  const { estimateCostUsd } = await import('../../lib/ai-usage')
  void estimateCostUsd
  const medir = async (hacer: () => Promise<{ motivo?: string; entrada: number; salida: number }>): Promise<Resultado> => {
    const inicio = Date.now()
    try {
      const r = await hacer()
      return { ok: !r.motivo, motivo: r.motivo, ms: Date.now() - inicio, entrada: r.entrada, salida: r.salida }
    } catch (e) {
      return { ok: false, motivo: `error: ${limpio(e instanceof Error ? e.message : String(e)).slice(0, 120)}`, ms: Date.now() - inicio, entrada: 0, salida: 0 }
    }
  }
  const modeloDe = (c: Candidato) => (SIMULADO ? modeloSimulado(uso, c.id) : modeloReal(uso, c.spec))

  if (uso === 'generacion') {
    const { generateQuiz } = await import('../../lib/quiz-generation')
    return (c, n) =>
      medir(async () => {
        const t = TEMAS[n % TEMAS.length]
        const comb = COMBINACIONES[n % COMBINACIONES.length]
        const topics = [{ id: 't1', name: t.tema }]
        const cuenta = { entrada: 0, salida: 0, descartadas: 0 }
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
            cuenta.entrada += u?.inputTokens ?? 0
            cuenta.salida += u?.outputTokens ?? 0
          },
          { tanda: () => {}, descarte: () => cuenta.descartadas++ },
          { modelo: await modeloDe(c) },
        )
        const motivo = !r.ok
          ? `no generó: ${limpio(r.message).slice(0, 100)}`
          : r.questions.length < PREGUNTAS
            ? `entregó ${r.questions.length} de ${PREGUNTAS} (${cuenta.descartadas} descartadas)`
            : undefined
        return { motivo, ...cuenta }
      })
  }

  if (uso === 'pista') {
    const { pensarPista } = await import('../../lib/pista-ia')
    const { limpiarPista } = await import('../../lib/pista')
    return (c, n) =>
      medir(async () => {
        const p = PREGUNTAS_DE_PISTA[n % PREGUNTAS_DE_PISTA.length]
        const question = { id: 'q1', type: 'multiple_choice' as const, topic: 't1', topicName: p.materia, question: p.question, options: p.options, correctAnswer: p.correctAnswer, explanation: '' }
        let entrada = 0
        let salida = 0
        let pista: string | null
        if (SIMULADO) {
          // pensarPista elige el modelo por el registro y no admite uno inyectado:
          // en simulado se llama al mismo esquema con el modelo falso.
          const r = await generateObject({ model: await modeloDe(c), schema: z.object({ pista: z.string() }), prompt: p.question })
          entrada = r.usage?.inputTokens ?? 0
          salida = r.usage?.outputTokens ?? 0
          pista = limpiarPista(r.object.pista)
        } else {
          const variable = 'MAESTRIA_MODELO_PISTA'
          const antes = { v: process.env[variable], r: process.env.MAESTRIA_MODELO_RESPALDO }
          process.env[variable] = c.spec
          process.env.MAESTRIA_MODELO_RESPALDO = 'ninguno'
          try {
            pista = await pensarPista({
              question: question as never,
              nivel: p.nivel,
              grado: p.grado,
              materia: p.materia,
              onUsage: (u) => {
                entrada = u?.inputTokens ?? 0
                salida = u?.outputTokens ?? 0
              },
            })
          } finally {
            if (antes.v === undefined) delete process.env[variable]
            else process.env[variable] = antes.v
            if (antes.r === undefined) delete process.env.MAESTRIA_MODELO_RESPALDO
            else process.env.MAESTRIA_MODELO_RESPALDO = antes.r
          }
        }
        return { motivo: pista ? undefined : 'sin pista (reveló la respuesta o vino vacía)', entrada, salida }
      })
  }

  if (uso === 'devolucion') {
    const { buildExplainErrorPrompt, getEducationContext, quitarEmojis } = await import('../../lib/education-context')
    return (c, n) =>
      medir(async () => {
        const e = ERRORES[n % ERRORES.length]
        const ctx = getEducationContext(e.nivel, e.grado, e.subject)
        const r = await generateText({
          model: await modeloDe(c),
          messages: [{ role: 'user', content: buildExplainErrorPrompt({ ctx, question: e.question, selectedText: e.selectedText, correctText: e.correctText, topic: e.topic, subject: e.subject }) }],
          maxOutputTokens: 4000,
          temperature: SIMULADO || c.spec.startsWith('google/') ? 0.5 : undefined,
        })
        const texto = ctx.permiteEmojis ? r.text : quitarEmojis(r.text)
        // Calidad: las 4 secciones que la ruta espera (extrae la 1 y la 4).
        const secciones = [1, 2, 3, 4].filter((k) => new RegExp(`## ${k}\\.`).test(texto)).length
        return { motivo: secciones < 4 ? `faltan secciones (${secciones} de 4)` : undefined, entrada: r.usage?.inputTokens ?? 0, salida: r.usage?.outputTokens ?? 0 }
      })
  }

  // lectura de programa
  const { AREA_IDS, CARACTERES } = await import('../../lib/areas')
  const esquema = z.object({
    units: z.array(z.object({ name: z.string().min(1), topics: z.array(z.object({ name: z.string().min(1) })).min(1), caracter: z.enum(CARACTERES).nullable().optional() })).min(1),
    area: z.enum(AREA_IDS).nullable().optional(),
    areaConfianza: z.number().min(0).max(1).nullable().optional(),
    nivel: z.string().nullable().optional(),
    grado: z.string().nullable().optional(),
  })
  const instrucciones = await instruccionesDeExtraccion()
  return (c, n) =>
    medir(async () => {
      const texto = PROGRAMAS[n % PROGRAMAS.length]
      const r = await generateObject({
        model: await modeloDe(c),
        schema: esquema,
        schemaName: 'programStructure',
        schemaDescription: 'Estructura curricular con unidades y temas',
        system: 'Eres un asistente academico. Extrae una estructura curricular jerarquica precisa.',
        prompt: `${instrucciones}\n\nSeccion prioritaria detectada:\n${texto}\n\nDocumento completo (respaldo):\n${texto}`,
        temperature: SIMULADO || c.spec.startsWith('google/') ? 0.2 : undefined,
        maxOutputTokens: 8000,
      })
      const temas = r.object.units.reduce((s, u) => s + u.topics.length, 0)
      return { motivo: temas < 3 ? `muy pocos temas (${temas})` : undefined, entrada: r.usage?.inputTokens ?? 0, salida: r.usage?.outputTokens ?? 0 }
    })
}

// ─── Principal ───────────────────────────────────────────────────────────────

async function main() {
  const { estimateCostUsd } = await import('../../lib/ai-usage')
  const { AI_MODEL } = await import('../../lib/ai-model')
  const { Budget, BudgetExceededError } = await import('./lib/budget')

  if (REAL && !process.env.AI_GATEWAY_API_KEY && !process.env.ANTHROPIC_API_KEY) {
    console.error('Falta AI_GATEWAY_API_KEY (o ANTHROPIC_API_KEY) en .env.local para medir a Claude.')
    process.exit(1)
  }

  const candidatos: Candidato[] = [
    { spec: `google/${AI_MODEL}`, id: AI_MODEL },
    { spec: 'anthropic/claude-haiku-5-5', id: 'claude-haiku-5-5' },
    ...(CON_SONNET ? [{ spec: 'anthropic/claude-sonnet-5-5', id: 'claude-sonnet-5-5' }] : []),
  ]
  const presupuesto = new Budget(MAX_USD)
  const resultados = new Map<string, Resultado[]>()
  let cortada: string | null = null
  const sinClave = new Set<string>()

  console.log(`${SIMULADO ? 'SIMULADO (modelos falsos, US$ 0)' : 'REAL'} · ${CASOS} casos por uso · techo US$ ${MAX_USD.toFixed(2)} · ${candidatos.map((c) => c.id).join(', ')}`)

  try {
    for (const uso of USOS) {
      const medicion = await construir(uso)
      for (const c of candidatos) {
        const lista: Resultado[] = []
        resultados.set(`${uso}|${c.id}`, lista)
        if (sinClave.has(c.id)) continue
        for (let n = 0; n < CASOS; n++) {
          const r = await medicion(c, n)
          if (n === 0 && esFalloDeClave(r.motivo)) {
            // La clave no sirve: no se sigue intentando con este modelo en ningún uso.
            sinClave.add(c.id)
            console.log(`${ETIQUETA[uso]} · ${c.id}: ${SIN_CLAVE}. No se sigue intentando.`)
            break
          }
          lista.push(r)
          const costo = estimateCostUsd(c.id, r.entrada, r.salida)
          console.log(`${ETIQUETA[uso]} · ${c.id} · caso ${n + 1}: ${r.ok ? 'ok' : `NO (${r.motivo})`} · ${seg(r.ms)} · ${usd(costo)}`)
          presupuesto.add(SIMULADO ? 0 : costo, `${uso} / ${c.id} / caso ${n + 1}`)
        }
      }
    }
  } catch (e) {
    if (e instanceof BudgetExceededError) cortada = e.message
    else throw e
  }

  const tabla = USOS.map((uso) => {
    const lineas = candidatos
      .map((c) => {
        const rs = resultados.get(`${uso}|${c.id}`) ?? []
        if (sinClave.has(c.id)) return `| ${c.id} | — | — | — | — | — | ${SIN_CLAVE} |`
        if (!rs.length) return `| ${c.id} | — | — | — | — | — | sin medir (techo de gasto) |`
        const ok = rs.filter((r) => r.ok).length
        const costos = rs.map((r) => estimateCostUsd(c.id, r.entrada, r.salida))
        const motivos = [...new Set(rs.filter((r) => !r.ok).map((r) => r.motivo))].slice(0, 2).join('; ')
        const ms = rs.map((r) => r.ms)
        return `| ${c.id} | ${ok} de ${rs.length} | ${rs.length - ok} | ${seg(percentil(ms, 0.5))} | ${seg(percentil(ms, 0.9))} | ${usd(costos.reduce((a, b) => a + b, 0) / rs.length)} | ${motivos || '—'} |`
      })
      .join('\n')
    return `### ${ETIQUETA[uso]}\n\n| Modelo | Funcionaron | Descartados | Tiempo p50 | Tiempo p90 | Costo por llamada | Motivo de descarte |\n|---|---|---|---|---|---|---|\n${lineas}`
  }).join('\n\n')

  const fecha = '2026-11-30'
  const informe = `# Modelos por uso (${fecha})${SIMULADO ? ' — SIMULADO (modelos falsos: los números no significan nada)' : ''}

Sólo medición (tanda AH · AH4): **no se cambió ningún modelo por defecto.** ${CASOS} casos por uso y modelo, con los mismos prompts que arma la app. Generado por \`scripts/qa/comparar-por-uso.ts\`${SIMULADO ? ' en modo simulado' : ''}.

Descartado = esquema inválido, validador de calidad (pista que revela la respuesta, devolución sin sus 4 secciones, generación con menos preguntas que las pedidas, lectura con casi ningún tema) o error del proveedor. Costo = \`estimateCostUsd\` con los tokens reales de cada llamada. Gasto total medido: ${presupuesto.summary()}.${cortada ? `\n\n**La corrida se cortó por el techo de gasto:** ${cortada.split('\n')[0]}` : ''}

${tabla}
`
  const carpeta = SIMULADO ? join(tmpdir(), 'maestria-modelos-por-uso-simulado') : join('docs', 'calidad')
  mkdirSync(carpeta, { recursive: true })
  const archivo = join(carpeta, `modelos-por-uso-${fecha}.md`)
  writeFileSync(archivo, informe)
  console.log(`\n${tabla}\n\n${presupuesto.summary()}\nListo: ${archivo}`)
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
