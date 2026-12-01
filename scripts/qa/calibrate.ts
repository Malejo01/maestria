/**
 * Corre los agentes contra el set de calibración y mide si sirven.
 *
 * Este script no genera nada: lee el fixture commiteado y evalúa. Iterar la
 * rúbrica cuesta sólo evaluación (~USD 0,10 por persona), así que se puede
 * iterar sin mirar el reloj.
 *
 * El gate está en lib/qa/calibration.ts y es explícito: recall 1,0 sobre los
 * casos reales conocidos como malos, precisión ≥ 0,9 sobre los que exigen
 * silencio. Un agente que no cumple no se usa contra contenido nuevo y este
 * script sale con código ≠ 0.
 *
 * El evaluador sale de lib/modelos-ia.ts (uso `evaluar_calidad`): Claude, sin
 * respaldo y sin caída a Gemini. Sin clave de Claude el modo completo no corre.
 *
 * Uso:
 *   npx tsx scripts/qa/calibrate.ts --env=staging
 *   npx tsx scripts/qa/calibrate.ts --lint-only                # sin tokens: sólo lo determinista
 *   npx tsx scripts/qa/calibrate.ts --persona=superior-matematica-sistemas
 *   npx tsx scripts/qa/calibrate.ts --model=claude-opus-5 --effort=medium
 *   npx tsx scripts/qa/calibrate.ts --max-usd=2                # techo de gasto de la corrida
 *   npx tsx scripts/qa/calibrate.ts --simulado                 # evaluador oráculo falso, USD 0, sin base
 *
 * Sin API de Claude, con un evaluador externo (un agente que lee el JSON a ciegas):
 *   npx tsx scripts/qa/calibrate.ts --env=staging --exportar=qa-externo/calibracion
 *       escribe, por persona, <dir>/calibracion-<persona>.ciego.json (preguntas sin defectos esperados)
 *   npx tsx scripts/qa/calibrate.ts --env=staging --importar-hallazgos=<archivo.json|carpeta> [--evaluador-externo=nombre]
 *       puntúa con scoreCalibration/evaluateGate los hallazgos que devolvió el evaluador
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import * as dotenv from 'dotenv'
import { resolveDbTarget } from '../lib/db-target'
import { personaById } from '../../lib/qa/personas'
import { DEFAULT_PRECISION_THRESHOLD } from '../../lib/qa/calibration'
import { reportPath, serializeReport } from '../../lib/qa/report'
import { loadGroundTruth, type GroundTruth } from './lib/curriculum-ground-truth'
import { ClaveRechazadaError, evaluate, requireApiKey, resolverModeloDelFlag, type Effort } from './lib/evaluator'
import { evaluadorDeCalidad } from '../../lib/modelos-ia'
import { Budget, DEFAULT_MAX_USD } from './lib/budget'
import { cargarClavesDeIA } from './lib/entorno'
import { leerArchivosImportados, leerHallazgosImportados, nombreArchivoCiego } from './lib/externo'
import {
  agruparPorPersona,
  calibrarPersona,
  exportarCalibracionCiega,
  leerFixture,
  resumenDeCalibracion,
  type DepsCalibracion,
  type ResultadoCalibracion,
} from './lib/calibracion-run'
import { evaluadorOraculo, groundTruthSimulado } from './lib/simulado'

function readFlag(name: string): string | null {
  const flag = process.argv.find((arg) => arg.startsWith(`--${name}=`))
  return flag ? flag.slice(name.length + 3) : null
}
const hasFlag = (name: string) => process.argv.includes(`--${name}`)

async function run() {
  const envFileFlag = readFlag('env-file')
  if (envFileFlag) dotenv.config({ path: envFileFlag })
  cargarClavesDeIA()

  const lintOnly = hasFlag('lint-only')
  const simulado = hasFlag('simulado')
  const exportDir = readFlag('exportar')
  const importFile = readFlag('importar-hallazgos')
  const nombreExterno = readFlag('evaluador-externo') ?? 'agente-externo'
  const model = readFlag('model') ?? undefined
  const effort = (readFlag('effort') ?? undefined) as Effort | undefined
  const onlyPersona = readFlag('persona')
  const precisionThreshold = Number(readFlag('precision') ?? DEFAULT_PRECISION_THRESHOLD)
  const budget = new Budget(Number(readFlag('max-usd') ?? DEFAULT_MAX_USD))
  const usaModelo = !lintOnly && !simulado && !exportDir && !importFile

  // Antes de tocar la base ni armar un prompt: si falta la clave, que falle acá
  // y no después de haber gastado medio script.
  if (model) process.env.MAESTRIA_MODELO_EVALUAR_CALIDAD = resolverModeloDelFlag(model)
  if (usaModelo) requireApiKey()
  const modeloUsado = usaModelo ? evaluadorDeCalidad(process.env).id : undefined

  const fixture = leerFixture()
  console.log(`\nSet de calibración: ${fixture.cases.length} casos del ${fixture.fechaDiagnostico}`)
  console.log(
    `Modo: ${
      simulado
        ? 'SIMULADO (evaluador oráculo, USD 0)'
        : exportDir
          ? `exportar a ciegas → ${exportDir}`
          : importFile
            ? `importar hallazgos de un evaluador externo (${nombreExterno})`
            : lintOnly
              ? 'sólo lint (sin tokens)'
              : `evaluar_calidad${model ? ` (${model})` : ''} · techo USD ${budget.remainingUsd.toFixed(2)}`
    }`
  )

  let groundTruth: DepsCalibracion['groundTruth']
  if (simulado) {
    groundTruth = async (personaId, materia) => groundTruthSimulado(personaById(personaId), materia)
  } else {
    const target = await resolveDbTarget({
      action: 'leer curriculum para calibrar los agentes de contenido',
      destructive: false,
    })
    if (target.isRealProduction || target.environment !== 'staging') {
      throw new Error('Este script sólo corre contra staging y el marcador dice "' + target.environment + '". Usá --env=staging.')
    }
    const cache = new Map<string, Promise<GroundTruth>>()
    groundTruth = (personaId, materia) => {
      const key = `${personaId}|${materia}`
      if (!cache.has(key)) cache.set(key, loadGroundTruth(target.sql, personaById(personaId), materia))
      return cache.get(key) as Promise<GroundTruth>
    }
  }

  const groups = agruparPorPersona(fixture.cases)

  // ── Exportar a ciegas ────────────────────────────────────────────────────
  if (exportDir) {
    mkdirSync(exportDir, { recursive: true })
    for (const [personaId, cases] of groups) {
      if (onlyPersona && personaId !== onlyPersona) continue
      const archivo = await exportarCalibracionCiega(personaId, cases, groundTruth)
      const ruta = join(exportDir, nombreArchivoCiego(personaId, 'calibracion'))
      writeFileSync(ruta, `${JSON.stringify(archivo, null, 2)}\n`, 'utf8')
      console.log(`  ✔ ${ruta} (${archivo.preguntas.length} preguntas, sin defectos esperados)`)
    }
    console.log('\nPasale cada archivo a un evaluador, que complete `findings` y `summary`, y volvé con --importar-hallazgos.\n')
    return
  }

  // ── Hallazgos importados ─────────────────────────────────────────────────
  const importados = importFile
    ? new Map(
        leerHallazgosImportados(leerArchivosImportados(importFile, 'calibracion'), {
          tipoEsperado: 'calibracion',
          personaPorId: personaById,
          cantidadDePreguntas: (persona) => groups.get(persona)?.length ?? 0,
        }).map((h) => [h.persona, h])
      )
    : null

  const results: ResultadoCalibracion[] = []
  for (const [personaId, cases] of groups) {
    if (onlyPersona && personaId !== onlyPersona) continue

    const externos = importados?.get(personaId)
    if (importados && !externos) {
      console.log(`\n  (sin hallazgos importados para ${personaId}: se saltea)`)
      continue
    }
    const deps: DepsCalibracion = {
      groundTruth,
      budget,
      modeloUsado,
      ...(externos
        ? { externos: { findings: externos.findings, summary: externos.summary, descartados: externos.descartados, evaluador: nombreExterno } }
        : simulado
          ? { evaluar: evaluadorOraculo(cases) }
          : usaModelo
            ? { evaluar: evaluate }
            : {}),
    }

    console.log(`\n${'═'.repeat(78)}\n  ${personaById(personaId).label}`)
    console.log(`  ${cases.length} caso(s) — ${cases.filter((c) => c.provenance === 'real').length} real(es), ${cases.filter((c) => c.provenance === 'synthetic').length} sintético(s)`)
    console.log('═'.repeat(78))

    const resultado = await calibrarPersona(personaId, cases, deps, { model, effort, precisionThreshold })
    results.push(resultado)

    console.log(`  currículum: ${resultado.unitCount} unidad/es · lint: ${resultado.lintCount} hallazgo(s) determinista(s)`)
    if (resultado.evaluador !== 'ninguno') {
      console.log(`  ${resultado.evaluador === 'externo' ? 'evaluador externo' : 'modelo'}: ${resultado.modelCount} hallazgo(s) · USD ${resultado.costUsd.toFixed(4)} · ${resultado.cacheReadTokens} tok de caché leídos`)
      if (resultado.dropped > 0) console.log(`  ⚠ ${resultado.dropped} finding(s) descartado(s) (pregunta inexistente o dimensión que no aplica)`)
    }
    console.log('')
    for (const line of resumenDeCalibracion(resultado).split('\n')) console.log(`  ${line}`)

    // La simulada no escribe un reporte «de verdad» al directorio de reportes.
    if (!simulado) {
      const ruta = join(process.cwd(), reportPath(personaId, 'calibration'))
      mkdirSync(dirname(ruta), { recursive: true })
      writeFileSync(ruta, serializeReport(resultado.reporte), 'utf8')
      console.log(`  reporte: ${reportPath(personaId, 'calibration')}`)
    }
  }

  console.log(`\n${'═'.repeat(78)}`)
  if (usaModelo) console.log(`  ${budget.summary()}`)
  for (const result of results) console.log(`  ${result.passed ? '✔' : '✘'} ${result.persona}`)
  console.log('═'.repeat(78))

  const failed = results.filter((result) => !result.passed)
  if (failed.length > 0) {
    console.log(`\n${failed.length} agente(s) sin calibrar. No se corren contra contenido nuevo hasta que pasen.\n`)
    // `exitCode` y no `process.exit()`: la conexión de Neon deja handles
    // abiertos y un exit abrupto hace abortar a libuv en Windows con un código
    // de salida que no es el que pusimos. CI necesita leer 0 ó 1, no un abort.
    process.exitCode = 1
  } else {
    console.log('\nTodos los agentes calibrados.\n')
  }
}

run().catch((error) => {
  if (error instanceof ClaveRechazadaError) {
    console.error(`\n[BLOQUEADO] ${error.message} Revisá ANTHROPIC_API_KEY o AI_GATEWAY_API_KEY.\n`)
  } else {
    console.error(`\n❌ ${error instanceof Error ? error.message : error}\n`)
  }
  process.exitCode = 1
})
