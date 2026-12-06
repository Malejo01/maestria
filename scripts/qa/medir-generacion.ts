/**
 * Tanda AM · AM1 — Medición de «generar en paralelo y a la vista».
 *
 * La misma tanda de pedidos dos veces: ANTES (sin stream: una sola tanda y el
 * cuestionario aparece entero al final) y DESPUÉS (lotes de 3–4 en paralelo,
 * `generateQuiz` con `enVivo`, que es lo que usa la ruta con Accept ndjson).
 * Por cada caso mide:
 *   - primera pregunta (ms hasta que llega la primera) y total (ms hasta el fin);
 *   - preguntas repetidas dentro del mismo cuestionario (mismo texto normalizado);
 *   - tipos pedidos contra tipos obtenidos;
 *   - preguntas entregadas contra pedidas y costo estimado.
 * Sin stream la primera pregunta es el total: el cuestionario sale entero.
 *
 *   npx tsx scripts/qa/medir-generacion.ts
 *     → SIMULADO (por defecto): modelo simulado con latencia proporcional, sin clave, sin gasto, sin base.
 *   npx tsx scripts/qa/medir-generacion.ts --real --env=staging --casos=20 --max-usd=2
 *     → modelo real (Haiku por el registro, sin respaldo). Corta cuando el gasto estimado llega al tope.
 *   Opciones: --modelo=anthropic/claude-haiku-5-5 · --salida=ruta.md
 *
 * El corte por gasto se mira ANTES de cada generación. Estima con lib/ai-usage.ts
 * (no cuenta pensamiento): dejá margen respecto del tope real.
 *
 * Los casos: la mitad de 10 preguntas y la otra de 15, con temas y combinaciones
 * de tipos distintos (los mismos 10 temas de comparar-gemini-claude.ts).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const argumento = (nombre: string) => process.argv.find((a) => a.startsWith(`--${nombre}=`))?.slice(nombre.length + 3)
const REAL = process.argv.includes('--real')
const CASOS = Math.max(1, Number(argumento('casos')) || 20)
const MAX_USD = Number(argumento('max-usd')) || 2
const MODELO_REAL = argumento('modelo') ?? 'anthropic/claude-haiku-5-5'
// Loop del 5/12: Gemini tiene tope USD 0. Nunca se mide con otro proveedor que Anthropic.
if (!MODELO_REAL.startsWith('anthropic/')) {
  console.error('Solo se mide con modelos de Anthropic (anthropic/...).')
  process.exit(1)
}

function leerEnv(archivo: string): Record<string, string> {
  if (!existsSync(archivo)) return {}
  return Object.fromEntries(
    readFileSync(archivo, 'utf8')
      .split(/\r?\n/)
      .map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/))
      .filter((m): m is RegExpMatchArray => m !== null)
      .map(([, k, v]) => [k, v.replace(/^["']|["']$/g, '')]),
  )
}

if (REAL) {
  if (!process.argv.includes('--env=staging')) {
    console.error('Lo real sólo corre contra staging: agregá --env=staging.')
    process.exit(1)
  }
  const staging = leerEnv('.env.staging.local')
  process.env.DATABASE_URL = staging.DATABASE_URL
  process.env.ANTHROPIC_API_KEY ||= staging.ANTHROPIC_API_KEY || ''
  process.env.AI_GATEWAY_API_KEY ||= staging.AI_GATEWAY_API_KEY || ''
  process.env.GOOGLE_GENERATIVE_AI_API_KEY ||= staging.GOOGLE_GENERATIVE_AI_API_KEY || ''
  if (!process.env.ANTHROPIC_API_KEY && !process.env.AI_GATEWAY_API_KEY) {
    console.log(`No hay ANTHROPIC_API_KEY ni AI_GATEWAY_API_KEY (ni en el entorno ni en .env.staging.local): la medición real se saltea.

Paso manual (PowerShell, desde la carpeta del repo):
  $env:ANTHROPIC_API_KEY = "<clave>"
  npx tsx scripts/qa/medir-generacion.ts --real --env=staging --casos=20 --max-usd=2`)
    process.exit(0)
  }
}

type Tipo = 'multiple_choice' | 'true_false' | 'short_answer'
const TEMAS: { materia: string; nivel: string; grado: string; temas: string[] }[] = [
  { materia: 'Matemática', nivel: 'Primario', grado: '5', temas: ['Fracciones equivalentes', 'Suma de fracciones', 'Comparar fracciones'] },
  { materia: 'Ciencias Naturales', nivel: 'Primario', grado: '6', temas: ['El sistema digestivo', 'La nutrición', 'La respiración'] },
  { materia: 'Matemática', nivel: 'Secundario', grado: '3', temas: ['Función lineal: pendiente y ordenada al origen', 'Ecuaciones de primer grado', 'Sistemas de ecuaciones'] },
  { materia: 'Lengua', nivel: 'Secundario', grado: '2', temas: ['El texto argumentativo', 'Conectores', 'La tesis y los argumentos'] },
  { materia: 'Historia', nivel: 'Secundario', grado: '4', temas: ['La Revolución de Mayo', 'Las invasiones inglesas', 'El Cabildo abierto'] },
  { materia: 'Química', nivel: 'Secundario', grado: '4', temas: ['Estequiometría básica', 'El mol', 'Balanceo de ecuaciones'] },
  { materia: 'Análisis Matemático I', nivel: 'Superior', grado: '1', temas: ['Límites y continuidad', 'Derivadas', 'Regla de la cadena'] },
  { materia: 'Contabilidad', nivel: 'Superior', grado: '1', temas: ['El patrimonio y sus variaciones', 'Partida doble', 'Balance general'] },
  { materia: 'Antropología', nivel: 'Superior', grado: '1', temas: ['El concepto de cultura', 'Trabajo de campo', 'Parentesco'] },
  { materia: 'Enfermería', nivel: 'Superior', grado: '2', temas: ['Control de signos vitales', 'Higiene de manos', 'Registro de enfermería'] },
]
const COMBINACIONES: { modo: 'teorico' | 'practico' | 'mixto'; tipos: Tipo[] }[] = [
  { modo: 'teorico', tipos: ['multiple_choice'] },
  { modo: 'practico', tipos: ['multiple_choice', 'short_answer'] },
  { modo: 'mixto', tipos: ['multiple_choice', 'true_false', 'short_answer'] },
  { modo: 'practico', tipos: ['multiple_choice', 'true_false'] },
]

/** Modelo simulado: latencia proporcional a lo que pide (escalada para que el script sea rápido). */
async function modeloSimulado() {
  const { MockLanguageModelV3 } = await import('ai/test')
  let serie = 0
  // Sin dígitos: la dedup numérica tomaría dos preguntas con el mismo número como la misma.
  const enLetras = (n: number) => [...String(n)].map((d) => 'abcdefghij'[Number(d)]).join('')
  return new MockLanguageModelV3({
    modelId: 'simulado',
    doGenerate: async (opciones) => {
      const texto = JSON.stringify(opciones.prompt)
      const n = Number(texto.match(/Genera (\d+) preguntas/)?.[1] ?? 3)
      const tipos = (texto.match(/EXACTAMENTE uno de estos valores: ([a-z_, ]+)\)/)?.[1] ?? 'multiple_choice').split(', ')
      // 60 ms de arranque y 35 ms por pregunta: una tanda de 10 tarda ~7 veces lo de una de 3.
      await new Promise((r) => setTimeout(r, 60 + 35 * n))
      const questions = Array.from({ length: n }, (_, i) => {
        serie++
        const type = tipos[i % tipos.length]
        const base = { id: `q${i + 1}`, topic: 't1', topicName: 'Tema', explanation: 'Porque así lo dice el modelo simulado.', question: `Explicá el caso ${enLetras(serie)} sobre ${Math.random().toString(36).replace(/[0-9.]/g, '').slice(0, 6)}` }
        if (type === 'true_false') return { ...base, type, question: `El caso ${enLetras(serie)} es siempre así`, correctAnswer: i % 2 === 0 }
        if (type === 'short_answer') return { ...base, type, acceptedAnswers: ['la respuesta'] }
        return { ...base, type: 'multiple_choice', options: ['La primera', 'La segunda', 'La tercera', 'La cuarta'], correctAnswer: i % 4 }
      })
      return {
        content: [{ type: 'text' as const, text: JSON.stringify({ questions }) }],
        finishReason: { unified: 'stop' as const, raw: 'stop' },
        usage: { inputTokens: { total: 3000, noCache: 3000, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 120 * n, text: 120 * n, reasoning: 0 } },
        warnings: [],
      }
    },
  })
}

async function modeloReal() {
  const { modeloPara } = await import('../../lib/modelos-ia')
  return modeloPara('generar_cuestionario', {}, { ...process.env, MAESTRIA_MODELO_GENERAR_CUESTIONARIO: MODELO_REAL, MAESTRIA_MODELO_RESPALDO: 'ninguno', MAESTRIA_ESFUERZO_GENERAR_CUESTIONARIO: process.env.MAESTRIA_ESFUERZO_GENERAR_CUESTIONARIO ?? 'bajo' }).modelo
}

interface Medida {
  caso: number
  forma: 'antes' | 'despues'
  entregadas: number
  pedidas: number
  primeraMs: number
  totalMs: number
  repetidas: number
  tiposPedidos: number
  tiposObtenidos: number
  entrada: number
  salida: number
  error?: string
}

const prom = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
const mediana = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor((xs.length - 1) / 2)] : 0)
const seg = (ms: number) => `${(ms / 1000).toFixed(1).replace('.', ',')} s`
const usd = (v: number) => `US$${v.toFixed(4).replace('.', ',')}`

async function main() {
  const { generateQuiz } = await import('../../lib/quiz-generation')
  const { estimateCostUsd } = await import('../../lib/ai-usage')
  const { contenidoParaComparar, normalizeQuestionText } = await import('../../lib/question-dedup')
  const modelo = REAL ? await modeloReal() : await modeloSimulado()
  const precio = REAL ? (MODELO_REAL.split('/').pop() ?? MODELO_REAL) : 'simulado'

  const medidas: Medida[] = []
  let gastado = 0
  for (let caso = 0; caso < CASOS; caso++) {
    const t = TEMAS[caso % TEMAS.length]
    const c = COMBINACIONES[Math.floor(caso / TEMAS.length + caso) % COMBINACIONES.length]
    const pedidas = caso % 2 === 0 ? 10 : 15
    const topics = t.temas.map((name, i) => ({ id: `t${i + 1}`, name }))
    const pedido = () => ({
      subject: t.materia,
      subjectUnits: [{ name: 'Unidad 1', topics }],
      topics,
      mode: c.modo,
      previousQuestions: [],
      questionCount: pedidas,
      nivel: t.nivel,
      grado: t.grado,
      carrera: '',
      difficulty: 'intermedio',
      explicitQuestionTypes: c.tipos as never[],
      tiposAGarantizar: c.tipos as never[],
    })

    for (const forma of ['antes', 'despues'] as const) {
      if (gastado >= MAX_USD) {
        console.log(`Tope de gasto alcanzado (${usd(gastado)} de ${usd(MAX_USD)}): se corta antes del caso ${caso + 1}.`)
        return terminar(medidas, gastado, estimateCostUsd, precio)
      }
      const uso = { entrada: 0, salida: 0 }
      const inicio = Date.now()
      let primeraMs = 0
      const recibidas: Record<string, unknown>[] = []
      let medida: Medida
      try {
        const r = await generateQuiz(
          pedido(),
          (u) => {
            uso.entrada += u?.inputTokens ?? 0
            uso.salida += u?.outputTokens ?? 0
          },
          undefined,
          {
            modelo: modelo as never,
            ...(forma === 'despues'
              ? {
                  enVivo: {
                    alPregunta: ({ pregunta }: { pregunta: unknown }) => {
                      if (recibidas.length === 0) primeraMs = Date.now() - inicio
                      recibidas.push(pregunta as Record<string, unknown>)
                    },
                  },
                }
              : {}),
          },
        )
        const totalMs = Date.now() - inicio
        const preguntas = r.ok ? (r.questions as unknown as Record<string, unknown>[]) : []
        const textos = preguntas.map((q) => normalizeQuestionText(contenidoParaComparar(q as never)))
        const tipos = new Set(preguntas.map((q) => String(q.type)))
        medida = {
          caso: caso + 1,
          forma,
          entregadas: preguntas.length,
          pedidas,
          primeraMs: forma === 'antes' ? totalMs : primeraMs || totalMs,
          totalMs,
          repetidas: textos.length - new Set(textos).size,
          tiposPedidos: c.tipos.length,
          tiposObtenidos: c.tipos.filter((x) => tipos.has(x)).length,
          entrada: uso.entrada,
          salida: uso.salida,
          error: r.ok ? undefined : r.message,
        }
      } catch (e) {
        const totalMs = Date.now() - inicio
        medida = { caso: caso + 1, forma, entregadas: recibidas.length, pedidas, primeraMs: primeraMs || totalMs, totalMs, repetidas: 0, tiposPedidos: c.tipos.length, tiposObtenidos: 0, entrada: uso.entrada, salida: uso.salida, error: e instanceof Error ? e.message.slice(0, 160) : String(e) }
      }
      medidas.push(medida)
      gastado += estimateCostUsd(precio, medida.entrada, medida.salida)
      console.log(`caso ${medida.caso} · ${forma}: ${medida.error ? `ERROR ${medida.error}` : 'ok'} · ${medida.entregadas}/${pedidas} · primera ${seg(medida.primeraMs)} · total ${seg(medida.totalMs)} · ${usd(gastado)} acumulado`)
    }
  }
  return terminar(medidas, gastado, estimateCostUsd, precio)
}

function terminar(medidas: Medida[], gastado: number, estimateCostUsd: (m: string, i: number, o: number) => number, precio: string) {
  const resumen = (forma: Medida['forma'], pedidas?: number) => {
    const ms = medidas.filter((m) => m.forma === forma && (pedidas === undefined || m.pedidas === pedidas))
    const ok = ms.filter((m) => !m.error)
    const tiposP = ms.reduce((s, m) => s + m.tiposPedidos, 0)
    const tiposO = ms.reduce((s, m) => s + m.tiposObtenidos, 0)
    return {
      casos: ms.length,
      funcionaron: `${ok.length} de ${ms.length}`,
      primera: `${seg(mediana(ms.map((m) => m.primeraMs)))} / ${seg(prom(ms.map((m) => m.primeraMs)))}`,
      total: `${seg(mediana(ms.map((m) => m.totalMs)))} / ${seg(prom(ms.map((m) => m.totalMs)))}`,
      entregadas: `${ms.reduce((s, m) => s + m.entregadas, 0)} de ${ms.reduce((s, m) => s + m.pedidas, 0)}`,
      repetidas: ms.reduce((s, m) => s + m.repetidas, 0),
      tipos: `${tiposO} de ${tiposP}`,
      costo: usd(ms.reduce((s, m) => s + estimateCostUsd(precio, m.entrada, m.salida), 0)),
    }
  }
  const filas = (['antes', 'despues'] as const).flatMap((forma) =>
    [undefined, 10, 15].map((n) => ({ forma, n, ...resumen(forma, n) })).filter((f) => f.casos > 0),
  )
  const tabla = [
    '| Forma | Preguntas | Casos | Funcionaron | Primera (mediana / prom.) | Total (mediana / prom.) | Entregadas | Repetidas | Tipos | Costo |',
    '|---|---|---|---|---|---|---|---|---|---|',
    ...filas.map((f) => `| ${f.forma === 'antes' ? 'Antes (sin stream)' : 'Después (en paralelo)'} | ${f.n ?? 'todas'} | ${f.casos} | ${f.funcionaron} | ${f.primera} | ${f.total} | ${f.entregadas} | ${f.repetidas} | ${f.tipos} | ${f.costo} |`),
  ].join('\n')
  const cabecera = `# Medición de «generar en paralelo y a la vista» (AM1)\n\n${REAL ? `Modelo real: ${MODELO_REAL}, contra staging.` : '**SIMULADO**: modelo simulado con latencia proporcional. Sirve para probar el script, no para decidir.'} Gasto estimado: ${usd(gastado)} (tope ${usd(MAX_USD)}).\n\nMeta: primera pregunta < 6 s y 10 preguntas < 14 s (mediana) con Haiku.\n\n`
  const texto = `${cabecera}${tabla}\n`
  console.log(`\n${texto}`)
  const archivo = argumento('salida') ?? (REAL ? join('docs', 'calidad', `generacion-en-paralelo-${new Date().toISOString().slice(0, 10)}.md`) : join(tmpdir(), 'medir-generacion-simulado.md'))
  mkdirSync(join(archivo, '..'), { recursive: true })
  writeFileSync(archivo, texto, 'utf8')
  console.log(`Escrito en ${archivo}`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
