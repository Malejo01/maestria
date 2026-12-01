/**
 * FASE 0.5 · Agentes de QA — corre las cinco personas: genera cuestionarios con el
 * modelo de hoy (Gemini), les pasa el lint determinista y los evalúa con Claude.
 *
 *   npx tsx scripts/qa/run-agents.ts --env=staging                      # completo (exige clave de Claude)
 *   npx tsx scripts/qa/run-agents.ts --env=staging --sin-evaluador      # Gemini real + lint, sin Claude
 *   npx tsx scripts/qa/run-agents.ts --simulado --cuestionarios=2       # todo falso, USD 0, sin base ni red
 *   npm run qa:semanal                                                  # la corrida de cada semana (AJ5)
 *
 * Qué hace, en orden:
 *   1. Elige el modo. El completo necesita ANTHROPIC_API_KEY o AI_GATEWAY_API_KEY: si falta,
 *      termina con «[BLOQUEADO] …» (código 2) SIN gastar nada ni tocar la base.
 *   2. CALIBRACIÓN: corre la de `calibrate.ts` (recall sobre known-bad reales, precisión sobre
 *      known-good, control cruzado, silencio por dimensión). Si no pasa, sale con código 1 y los
 *      números, y NO evalúa nada nuevo.
 *   3. Por persona (`--persona=a,b` o las cinco): `--cuestionarios=N` (10) de `--preguntas=N` (5)
 *      con `generateQuiz` sobre su programa de `curriculum` (staging, sólo lectura), lint, y la
 *      evaluación de Claude por cuestionario (uso `evaluar_calidad` de lib/modelos-ia.ts).
 *   4. Escribe `docs/calidad/qa-<fecha>.md` (tabla por persona + ejemplos con la pregunta completa)
 *      y `qa-<fecha>.json` (los QaReport de lib/qa/report.ts). Un día repetido se pisa.
 *
 * Modos:
 *   (por defecto)        Gemini real + lint + Claude. Código 0/1/2/3 (3 = cortó el techo de gasto).
 *   --sin-evaluador      Gemini real + lint. No pide clave de Claude. Informe `-sin-evaluador`.
 *   --simulado           Generador, evaluador y currículum falsos. Informe en una carpeta temporal.
 *   --exportar=<dir>     Genera (o simula) y escribe por persona un JSON «a ciegas» para un
 *                        evaluador externo (sin hallazgos del lint). No usa Claude.
 *   --importar-hallazgos=<archivo|dir>   Toma el JSON a ciegas ya completado por el evaluador externo
 *                        (con `findings` y `summary`), le suma el lint y arma el informe `-externo`.
 *                        Los hallazgos entran como source 'model' y el modelo se rotula `externo:<nombre>`
 *                        (`--evaluador-externo=<nombre>`). No genera ni gasta.
 *
 * Corrida semanal (AJ5): `npm run qa:semanal` = `run-agents.ts --env=staging` completo, con el tope de
 * `MAESTRIA_QA_MAX_USD` (USD 2 si no está). La corre Mauro o una tanda a mano; NO está programada en Vercel.
 * El resultado queda en `docs/calidad/qa-<fecha>.md` y `.json`. Sin clave de Claude termina en
 * «[BLOQUEADO]» (código 2) sin gastar; para igual tener algo esa semana, `npm run qa:semanal -- --sin-evaluador`.
 *
 * Evaluador: Claude Opus 5 (el de la calibración). `MAESTRIA_MODELO_EVALUAR_CALIDAD=anthropic/<modelo>` o
 * `--model=<modelo>` lo cambian; el flag se valida contra el catálogo de Claude al arrancar y el informe se
 * rotula con el modelo realmente usado (`evaluadorDeCalidad().id`), no con lo que se escribió.
 *
 * Rotación: la persona multi-materia (Primario 4.º) toma 2 de sus 6 materias por corrida. Sin `--rotacion=<n>`,
 * `n` = semanas desde 1970, así que cada `qa:semanal` avanza solo y tres semanas cubren las seis materias.
 * Para repetir una corrida exacta, fijá `--rotacion=<n>`.
 *
 * Otros: `--max-usd=<n>` (por defecto MAESTRIA_QA_MAX_USD o 2; cuenta Gemini Y Claude), `--model=<id>`
 * y `--effort=` para el evaluador, `--rotacion=<n>` (qué materias de la persona multi-materia),
 * `--salida=<dir>`. Sólo corre contra staging: sin `--env=staging` aborta.
 *
 * Las claves de IA se leen de .env.staging.local y .env.local (sólo ellas; DATABASE_URL de
 * .env.local NO se toca) y nunca se imprimen.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { resolveDbTarget } from '../lib/db-target'
import { PERSONAS, personaById, assertPersonaGrados, type Persona } from '../../lib/qa/personas'
import { reportDate, serializeReport } from '../../lib/qa/report'
import type { Question } from '../../lib/types'
import { Budget, BudgetExceededError } from './lib/budget'
import { loadGroundTruth, type GroundTruth } from './lib/curriculum-ground-truth'
import { ClaveRechazadaError, evaluate, requireApiKey, resolverModeloDelFlag, type Effort, type Evaluador } from './lib/evaluator'
import { evaluadorDeCalidad } from '../../lib/modelos-ia'
import { cargarClavesDeIA } from './lib/entorno'
import { armarArchivoCiego, leerArchivosImportados, leerHallazgosImportados, nombreArchivoCiego } from './lib/externo'
import { agruparPorPersona, calibrarPersona, leerFixture, resumenDeCalibracion, type DepsCalibracion, type ResultadoCalibracion } from './lib/calibracion-run'
import { renderizarInforme } from './lib/informe-md'
import { correrPersona, reporteDePersona, resultadoDesdeImportado, type DepsCorrida, type ResultadoPersona } from './lib/orquestador'
import { evaluadorOraculo, evaluadorSimulado, generarSimulado, groundTruthSimulado } from './lib/simulado'

const flag = (name: string): string | null => {
  const f = process.argv.find((a) => a.startsWith(`--${name}=`))
  return f ? f.slice(name.length + 3) : null
}
const hasFlag = (name: string) => process.argv.includes(`--${name}`)

const MENSAJE_BLOQUEADO = '[BLOQUEADO] falta ANTHROPIC_API_KEY o AI_GATEWAY_API_KEY válida'

function bloquear(detalle?: string): void {
  console.error(`\n${MENSAJE_BLOQUEADO}${detalle ? ` — ${detalle}` : ''}.`)
  console.error('  No se generó ni se evaluó nada y no se gastó nada.')
  console.error('  Alternativas sin API de Claude: --sin-evaluador (Gemini real + lint) o --exportar=<dir> con un evaluador externo.\n')
  process.exitCode = 2
}

function personasElegidas(): Persona[] {
  const f = flag('persona')
  if (!f) return [...PERSONAS]
  return f.split(',').map((id) => personaById(id.trim()))
}

function salidaDe(sufijo: string, simulado: boolean): string {
  const dir = flag('salida') ?? (simulado ? join(tmpdir(), 'maestria-qa-simulado') : join(process.cwd(), 'docs', 'calidad'))
  mkdirSync(dir, { recursive: true })
  return join(dir, `qa-${reportDate()}${sufijo}`)
}

async function run() {
  assertPersonaGrados()
  const simulado = hasFlag('simulado')
  const sinEvaluador = hasFlag('sin-evaluador')
  const exportDir = flag('exportar')
  const importRuta = flag('importar-hallazgos')
  const nombreExterno = flag('evaluador-externo') ?? 'agente-externo'
  const cuestionarios = Number(flag('cuestionarios') ?? 10)
  const preguntas = Number(flag('preguntas') ?? 5)
  const rotacion = Number(flag('rotacion') ?? Math.floor(Date.now() / (7 * 24 * 3600 * 1000)))
  const topeUsd = Number(flag('max-usd') ?? process.env.MAESTRIA_QA_MAX_USD ?? 2)
  const model = flag('model') ?? undefined
  const effort = (flag('effort') ?? undefined) as Effort | undefined
  const personas = personasElegidas()
  if (!Number.isInteger(cuestionarios) || cuestionarios < 1) throw new Error('--cuestionarios tiene que ser un entero ≥ 1.')
  if (!Number.isInteger(preguntas) || preguntas < 1) throw new Error('--preguntas tiene que ser un entero ≥ 1.')
  if (!(topeUsd > 0)) throw new Error('--max-usd tiene que ser un número > 0.')

  const completo = !simulado && !sinEvaluador && !exportDir && !importRuta
  // El completo y la calibración usan Claude; el resto no.
  const conCalibracion = completo || (simulado && !sinEvaluador && !exportDir && !importRuta)
  const budget = new Budget(topeUsd)

  if (!simulado) cargarClavesDeIA()
  if (model) process.env.MAESTRIA_MODELO_EVALUAR_CALIDAD = resolverModeloDelFlag(model)

  // 1) Sin clave de Claude el modo completo no hace NADA: ni base, ni Gemini.
  if (completo) {
    try {
      requireApiKey()
    } catch {
      bloquear()
      return
    }
  }

  // ── Importar hallazgos de un evaluador externo ────────────────────────────
  if (importRuta) {
    const lista = leerHallazgosImportados(leerArchivosImportados(importRuta, 'corrida'), {
      tipoEsperado: 'corrida',
      personaPorId: personaById,
      cantidadDePreguntas: (_p, archivo) => (Array.isArray(archivo.preguntas) ? archivo.preguntas.length : 0),
    })
    const resultados: ResultadoPersona[] = lista.map((h) => resultadoDesdeImportado(h, nombreExterno))
    escribirInforme(resultados, {
      modo: `evaluador externo (${nombreExterno}) — hallazgos importados; calibrá el evaluador externo con \`calibrate.ts --importar-hallazgos\``,
      sufijo: '-externo',
      simulado: false,
      calibracion: null,
      modeloGenerador: 'el de cada archivo (no se regeneró)',
      modeloEvaluador: `externo:${nombreExterno}`,
      topeUsd,
      effort: 'n/a',
    })
    return
  }

  // ── Base y generador ──────────────────────────────────────────────────────
  let groundTruth: DepsCorrida['groundTruth']
  let generar: DepsCorrida['generar']
  let modeloGenerador = 'simulado'
  const cache = new Map<string, Promise<GroundTruth>>()

  if (simulado) {
    groundTruth = async (persona, materia) => groundTruthSimulado(persona, materia)
    generar = async ({ persona, materia, quizIndex, preguntas: n }) => ({ questions: generarSimulado(persona, materia, quizIndex, n), costUsd: 0 })
  } else {
    if (!process.argv.includes('--env=staging')) {
      throw new Error('Sólo corre contra staging: agregá --env=staging (sin la flag, el destino sería .env.local = producción).')
    }
    if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
      throw new Error('Falta GOOGLE_GENERATIVE_AI_API_KEY (.env.local) para generar con Gemini.')
    }
    const target = await resolveDbTarget({ action: 'leer curriculum para las corridas de los agentes de QA', destructive: false })
    if (target.isRealProduction || target.environment !== 'staging') {
      throw new Error(`Este script sólo corre contra staging y el marcador dice "${target.environment}".`)
    }
    const { generateQuiz } = await import('../../lib/quiz-generation')
    const { estimateCostUsd } = await import('../../lib/ai-usage')
    const { idModeloPara } = await import('../../lib/modelos-ia')
    const { temasDelCuestionario } = await import('./lib/orquestador')
    modeloGenerador = idModeloPara('generar_cuestionario')

    groundTruth = (persona, materia) => {
      const key = `${persona.id}|${materia}`
      if (!cache.has(key)) cache.set(key, loadGroundTruth(target.sql, persona, materia))
      return cache.get(key) as Promise<GroundTruth>
    }
    generar = async ({ persona, materia, groundTruth: gt, quizIndex, preguntas: n }) => {
      const { temas } = temasDelCuestionario(gt, quizIndex)
      let entrada = 0
      let salida = 0
      let r: Awaited<ReturnType<typeof generateQuiz>>
      try {
        r = await generateQuiz(
        {
          subject: materia,
          subjectUnits: gt.units,
          topics: temas.map((name, j) => ({ id: `t${j + 1}`, name })),
          mode: persona.mode,
          previousQuestions: [],
          questionCount: n,
          nivel: persona.nivel,
          grado: persona.grado,
          carrera: persona.carrera ?? '',
          difficulty: persona.difficulty,
          explicitQuestionTypes: persona.questionTypes,
        } as Parameters<typeof generateQuiz>[0],
        (u) => {
          entrada += u?.inputTokens ?? 0
          salida += u?.outputTokens ?? 0
        }
        )
      } catch (error) {
        // Lo que se gastó antes de fallar también cuenta: viaja en el error y el orquestador lo suma.
        throw Object.assign(error instanceof Error ? error : new Error(String(error)), { costUsd: estimateCostUsd(modeloGenerador, entrada, salida) })
      }
      const costUsd = estimateCostUsd(modeloGenerador, entrada, salida)
      if (!r.ok) throw Object.assign(new Error(r.message), { costUsd })
      return { questions: r.questions as unknown as Question[], costUsd }
    }
  }

  console.log(`\nModo: ${simulado ? 'SIMULADO (USD 0)' : sinEvaluador || exportDir ? (exportDir ? 'Gemini real + lint, sin Claude (genera con Gemini y GASTA; el evaluador es externo)' : 'Gemini real + lint, sin Claude') : 'completo (Gemini + lint + Claude)'}`)
  console.log(`Personas: ${personas.map((p) => p.id).join(', ')} · ${cuestionarios} cuestionario(s) de ${preguntas} pregunta(s) · techo USD ${topeUsd.toFixed(2)}`)

  // ── 2) Calibración: antes de evaluar nada nuevo ───────────────────────────
  let calibracion: ResultadoCalibracion[] | null = null
  let evaluar: Evaluador | undefined
  if (completo) evaluar = evaluate
  else if (simulado && !sinEvaluador && !exportDir) evaluar = evaluadorSimulado

  if (conCalibracion) {
    const fixture = leerFixture()
    console.log(`\nCalibración (${fixture.cases.length} casos del ${fixture.fechaDiagnostico})${simulado ? ' — SIMULADA con oráculo' : ''}`)
    calibracion = []
    for (const [personaId, cases] of agruparPorPersona(fixture.cases)) {
      const deps: DepsCalibracion = {
        groundTruth: (id, materia) => groundTruth(personaById(id), materia),
        budget,
        evaluar: simulado ? evaluadorOraculo(cases) : evaluate,
        modeloUsado: simulado ? 'simulado' : evaluadorDeCalidad(process.env).id,
      }
      const r = await calibrarPersona(personaId, cases, deps, { model, effort })
      calibracion.push(r)
      for (const line of resumenDeCalibracion(r).split('\n')) console.log(`  ${line}`)
    }
    if (calibracion.some((r) => !r.passed)) {
      console.log(`\n[BLOQUEADO] la calibración no pasa (${budget.summary()}). No se evalúa contenido nuevo hasta que pase.`)
      console.log('  Iterá la rúbrica con `npx tsx scripts/qa/calibrate.ts --env=staging`.\n')
      process.exitCode = 1
      return
    }
    console.log('  Calibración OK: los agentes pueden correrse contra contenido nuevo.')
  }

  // ── Exportar a ciegas ─────────────────────────────────────────────────────
  const depsBase: Omit<DepsCorrida, 'evaluar'> = { groundTruth, generar, budget, log: console.log, model, effort }
  const resultados: ResultadoPersona[] = []
  let cortada = false

  for (const persona of personas) {
    console.log(`\n${persona.label}`)
    const r = await correrPersona(persona, { cuestionarios, preguntasPorCuestionario: preguntas, rotacion }, { ...depsBase, evaluar })
    if (simulado && evaluar) r.modo = 'simulado'
    resultados.push(r)
    if (r.cortadaPorTecho) {
      cortada = true
      console.log(`  ⚠ ${r.errores[r.errores.length - 1] ?? 'techo de gasto'}`)
      break
    }
  }

  if (exportDir) {
    mkdirSync(exportDir, { recursive: true })
    for (const r of resultados) {
      const gt = await groundTruth(r.persona, r.materias[0])
      const programas = await Promise.all(r.materias.map((m) => groundTruth(r.persona, m)))
      const archivo = armarArchivoCiego({
        persona: r.persona,
        tipo: 'corrida',
        materias: r.materias,
        programa: programas.map((p) => p.text).join('\n\n') || gt.text,
        preguntas: r.preguntas.map((p) => p.question),
        materiaDeCadaPregunta: r.preguntas.map((p) => p.materia),
        cuestionarioDeCadaPregunta: r.preguntas.map((p) => p.cuestionario),
      })
      const ruta = join(exportDir, nombreArchivoCiego(r.persona.id, 'corrida'))
      writeFileSync(ruta, `${JSON.stringify(archivo, null, 2)}\n`, 'utf8')
      console.log(`  ✔ ${ruta} (${archivo.preguntas.length} preguntas)`)
    }
    console.log(`\nGasto: ${budget.summary()}\nVolvé con: --importar-hallazgos=${exportDir}\n`)
    if (cortada) process.exitCode = 3
    return
  }

  const gastoGemini = resultados.reduce((s, r) => s + r.costoGeminiUsd, 0)
  escribirInforme(resultados, {
    modo: simulado ? 'SIMULADO — datos de mentira, no es un resultado de calidad' : sinEvaluador ? 'sin evaluador (Gemini real + lint determinista)' : 'completo (Gemini + lint + evaluador Claude)',
    sufijo: simulado ? '-simulado' : sinEvaluador ? '-sin-evaluador' : '',
    simulado,
    calibracion,
    modeloGenerador,
    modeloEvaluador: simulado ? 'simulado' : sinEvaluador ? 'ninguno' : evaluadorDeCalidad(process.env).id,
    topeUsd,
    effort: effort ?? 'default',
    gastoClaudeExtra: calibracion?.reduce((s, c) => s + c.costUsd, 0) ?? 0,
    gastoGeminiOverride: gastoGemini,
    cortada,
  })
  console.log(`\n${budget.summary()}`)
  if (cortada) process.exitCode = 3
}

interface OpcionesInforme {
  modo: string
  sufijo: string
  simulado: boolean
  calibracion: ResultadoCalibracion[] | null
  modeloGenerador: string
  modeloEvaluador: string
  topeUsd: number
  effort: string
  gastoClaudeExtra?: number
  gastoGeminiOverride?: number
  cortada?: boolean
}

function escribirInforme(resultados: ResultadoPersona[], o: OpcionesInforme): void {
  const base = salidaDe(o.sufijo, o.simulado)
  const gastoGemini = o.gastoGeminiOverride ?? resultados.reduce((s, r) => s + r.costoGeminiUsd, 0)
  const gastoClaude = resultados.reduce((s, r) => s + r.costoClaudeUsd, 0) + (o.gastoClaudeExtra ?? 0)
  const advertencias: string[] = []
  if (o.simulado) advertencias.push('SIMULADO: generador, evaluador y currículum son falsos. Este archivo no es un dato de calidad.')
  if (o.cortada) advertencias.push('La corrida se cortó por el techo de gasto: faltan cuestionarios o personas.')
  if (resultados.some((r) => r.modo === 'ninguno')) advertencias.push('Sin evaluador: sólo se muestran los hallazgos del lint determinista (formato, tolerancias, distractores equivalentes). Adecuación al nivel y al programa, corrección y distractores NO se midieron.')
  const calibradas = new Set(leerFixture().cases.map((c) => c.persona))
  const sinCasos = resultados.filter((r) => r.modo !== 'ninguno' && !calibradas.has(r.persona.id)).map((r) => r.persona.id)
  if (sinCasos.length > 0) {
    advertencias.push(`Sin casos de calibración propios (el fixture sólo cubre la persona de Superior): ${sinCasos.join(', ')}. Sus hallazgos del evaluador son una opinión sin calibrar, no una medición.`)
  }
  if (!o.calibracion && !o.simulado) advertencias.push('Este informe no pasó por la calibración de esta corrida: no lo cites como medición de calidad de Claude.')

  const md = renderizarInforme({
    fecha: reportDate(),
    modo: o.modo,
    modeloGenerador: o.modeloGenerador,
    modeloEvaluador: o.modeloEvaluador,
    calibracion: o.calibracion,
    calibracionNota: o.calibracion ? 'La calibración corrió antes que la evaluación, sobre qa-fixtures/calibration-2026-08-10.json.' : undefined,
    personas: resultados,
    gastoGeminiUsd: gastoGemini,
    gastoClaudeUsd: gastoClaude,
    topeUsd: o.topeUsd,
    advertencias,
  })
  writeFileSync(`${base}.md`, md, 'utf8')

  const json = resultados.map((r) => ({
    ...JSON.parse(serializeReport(reporteDePersona(r, o.modeloEvaluador, o.effort))),
    modo: r.modo,
    costoGeminiUsd: r.costoGeminiUsd,
    costoClaudeUsd: r.costoClaudeUsd,
    errores: r.errores,
    preguntas: r.preguntas.map((p) => ({ index: p.index, cuestionario: p.cuestionario, materia: p.materia, question: p.question })),
  }))
  writeFileSync(`${base}.json`, `${JSON.stringify(json, null, 2)}\n`, 'utf8')
  console.log(`\nInforme: ${base}.md\nJSON:    ${base}.json`)
}

run().catch((error) => {
  if (error instanceof ClaveRechazadaError) {
    bloquear(`${error.message} (no se gastó nada: el proveedor la rechazó)`)
    return
  }
  if (error instanceof BudgetExceededError) {
    console.error(`\n${error.message}\n`)
    process.exitCode = 3
    return
  }
  console.error(`\n❌ ${error instanceof Error ? error.message : error}\n`)
  process.exitCode = 1
})
