/**
 * La calibración como función: la usan `calibrate.ts` (el CLI) y `run-agents.ts`
 * (que no evalúa nada nuevo con Claude hasta que esto pase).
 *
 * No imprime ni sale del proceso: devuelve los números. Quien la llama decide
 * qué mostrar y con qué código termina.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CALIBRATION_CONTROL_PERSONAS, dimensionsForPersona, personaById } from '../../../lib/qa/personas'
import { lintQuestions } from '../../../lib/qa/lint-questions'
import {
  DEFAULT_PRECISION_THRESHOLD,
  evaluateGate,
  formatScore,
  scoreCalibration,
  type CalibrationCase,
  type CalibrationGate,
  type CalibrationScore,
} from '../../../lib/qa/calibration'
import { buildReport, type QaReport } from '../../../lib/qa/report'
import type { Finding, LlmDimension } from '../../../lib/qa/rubric'
import type { GroundTruth } from './curriculum-ground-truth'
import type { Evaluador, Effort } from './evaluator'
import type { Budget } from './budget'
import { armarArchivoCiego, type ArchivoCiego } from './externo'

export const FIXTURE_PATH = join(process.cwd(), 'qa-fixtures', 'calibration-2026-08-10.json')

export interface Fixture {
  generado: string
  fechaDiagnostico: string
  cases: CalibrationCase[]
}

export function leerFixture(path: string = FIXTURE_PATH): Fixture {
  return JSON.parse(readFileSync(path, 'utf8')) as Fixture
}

export function agruparPorPersona(cases: CalibrationCase[]): Map<string, CalibrationCase[]> {
  const groups = new Map<string, CalibrationCase[]>()
  for (const calibrationCase of cases) {
    const group = groups.get(calibrationCase.persona) ?? []
    group.push(calibrationCase)
    groups.set(calibrationCase.persona, group)
  }
  return groups
}

export interface DepsCalibracion {
  groundTruth: (personaId: string, materia: string) => Promise<GroundTruth>
  /** Sin evaluador ni hallazgos externos: sólo el lint (`--lint-only`). */
  evaluar?: Evaluador
  /** Hallazgos de un evaluador externo, ya validados, en el orden de los casos. */
  externos?: { findings: Finding[]; summary: string; descartados?: number; evaluador: string }
  budget?: Budget
  /** Modelo realmente usado (`evaluadorDeCalidad().id`) para rotular el reporte; nunca el flag. */
  modeloUsado?: string
}

export interface OpcionesCalibracion {
  model?: string
  effort?: Effort
  precisionThreshold?: number
}

export interface ResultadoCalibracion {
  persona: string
  label: string
  passed: boolean
  score: CalibrationScore
  gate: CalibrationGate
  unitCount: number
  lintCount: number
  modelCount: number
  costUsd: number
  dropped: number
  cacheReadTokens: number
  reporte: QaReport
  /** Cómo se evaluó: para rotular el reporte. */
  evaluador: 'ninguno' | 'modelo' | 'externo'
}

const SIN_MALOS_REALES = /^Sin casos reales conocidos como malos/

/**
 * El gate de una persona. Una persona de CONTROL (cónicas bajo Secundario 4to) no tiene casos malos por
 * diseño: su trabajo es que el agente se quede callado donde la misma pregunta es válida. Para ella no rige
 * «sin casos malos no hay con qué aprobar»; sí rigen la precisión y el lint sin falsos positivos.
 */
export function gateDe(personaId: string, score: CalibrationScore, precisionThreshold: number): CalibrationGate {
  const gate = evaluateGate(score, precisionThreshold)
  if (!CALIBRATION_CONTROL_PERSONAS.some((p) => p.id === personaId)) return gate
  const reasons = gate.reasons.filter((r) => !SIN_MALOS_REALES.test(r))
  return { passed: reasons.length === 0, reasons }
}

export async function calibrarPersona(
  personaId: string,
  cases: CalibrationCase[],
  deps: DepsCalibracion,
  opciones: OpcionesCalibracion = {}
): Promise<ResultadoCalibracion> {
  const persona = personaById(personaId)
  const materia = persona.materias[0]
  const questions = cases.map((c) => c.question)
  const precisionThreshold = opciones.precisionThreshold ?? DEFAULT_PRECISION_THRESHOLD

  const groundTruth = await deps.groundTruth(personaId, materia)
  const lintFindings = lintQuestions(questions, { nivel: persona.nivel, grado: persona.grado, materia })

  let modelFindings: Finding[] = []
  let summary = 'Sólo se corrió el chequeo determinista (--lint-only): el modelo no se consultó.'
  let costUsd = 0
  let dropped = 0
  let cacheReadTokens = 0
  let dimensionsEvaluated: LlmDimension[] = dimensionsForPersona(persona)
  let evaluador: ResultadoCalibracion['evaluador'] = 'ninguno'
  let modeloEtiqueta = 'none (--lint-only)'
  let esfuerzo = 'n/a'

  if (deps.externos) {
    modelFindings = deps.externos.findings
    summary = deps.externos.summary || 'Evaluador externo: sin resumen.'
    dropped = deps.externos.descartados ?? 0
    evaluador = 'externo'
    modeloEtiqueta = `externo:${deps.externos.evaluador}`
  } else if (deps.evaluar) {
    const result = await deps.evaluar({
      persona,
      materia,
      groundTruth,
      questions,
      model: opciones.model,
      effort: opciones.effort,
    })
    modelFindings = result.findings
    summary = result.summary
    costUsd = result.costUsd
    dropped = result.droppedFindings
    cacheReadTokens = result.usage.cacheReadTokens
    dimensionsEvaluated = result.dimensionsEvaluated
    deps.budget?.add(result.costUsd, `calibración de ${personaId}`)
    evaluador = 'modelo'
    modeloEtiqueta = deps.modeloUsado ?? 'evaluar_calidad'
    esfuerzo = opciones.effort ?? 'default'
  }

  const allFindings = [...lintFindings, ...modelFindings]
  const score = scoreCalibration(personaId, cases, allFindings)
  const gate = gateDe(personaId, score, precisionThreshold)

  const reporte = buildReport({
    persona: personaId,
    kind: 'calibration',
    findings: allFindings,
    summary: `${summary}\n\n${formatScore(score)}\n\nGate: ${gate.passed ? 'PASA' : 'NO PASA'}${gate.reasons.length > 0 ? `\n- ${gate.reasons.join('\n- ')}` : ''}`,
    model: modeloEtiqueta,
    effort: esfuerzo,
    questionCount: questions.length,
    dimensionsEvaluated: [...dimensionsEvaluated],
    evidenceCounts: {
      real: cases.filter((c) => c.provenance === 'real').length,
      synthetic: cases.filter((c) => c.provenance === 'synthetic').length,
    },
    costUsd,
    droppedFindings: dropped,
  })

  return {
    persona: personaId,
    label: persona.label,
    passed: gate.passed,
    score,
    gate,
    unitCount: groundTruth.unitCount,
    lintCount: lintFindings.length,
    modelCount: modelFindings.length,
    costUsd,
    dropped,
    cacheReadTokens,
    reporte,
    evaluador,
  }
}

/** El fixture de una persona a ciegas: las preguntas, sin `expected`, `mustNotFlag`, `note` ni ids de trazabilidad. */
export async function exportarCalibracionCiega(
  personaId: string,
  cases: CalibrationCase[],
  groundTruth: (personaId: string, materia: string) => Promise<GroundTruth>
): Promise<ArchivoCiego> {
  const persona = personaById(personaId)
  const materia = persona.materias[0]
  const gt = await groundTruth(personaId, materia)
  return armarArchivoCiego({
    persona,
    tipo: 'calibracion',
    materias: [materia],
    programa: gt.text,
    preguntas: cases.map((c) => c.question),
  })
}

/** Una línea por métrica, con el nombre de la persona. Para consola y para el informe. */
export function resumenDeCalibracion(r: ResultadoCalibracion): string {
  return [`${r.passed ? 'PASA' : 'NO PASA'} · ${r.label}`, ...formatScore(r.score).split('\n').map((l) => `  ${l}`), ...r.gate.reasons.map((x) => `  · ${x}`)].join('\n')
}
