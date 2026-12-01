/**
 * El núcleo de `run-agents.ts`, sin I/O propio: genera, lintea y evalúa por
 * persona con las dependencias que le pasan (reales, simuladas o externas).
 *
 * Una persona = N cuestionarios. Cada cuestionario se lintea y se evalúa por
 * separado (el prefijo cacheado del evaluador lo hace barato), y los hallazgos
 * se renumeran a un índice GLOBAL de la persona para que el informe pueda
 * hablar de «la pregunta 17 de esta persona».
 */
import type { Question } from '../../../lib/types'
import { dimensionsForPersona, materiasParaCorrida, personaById, type Persona } from '../../../lib/qa/personas'
import { lintQuestions } from '../../../lib/qa/lint-questions'
import { buildReport, type QaReport } from '../../../lib/qa/report'
import type { Finding, LlmDimension } from '../../../lib/qa/rubric'
import { BudgetExceededError, type Budget } from './budget'
import type { GroundTruth } from './curriculum-ground-truth'
import type { Effort, Evaluador } from './evaluator'
import { ClaveRechazadaError } from './evaluator'
import type { ArchivoCiego, HallazgosImportados } from './externo'

export type ModoEvaluador = 'claude' | 'ninguno' | 'externo' | 'simulado'

export interface DepsCorrida {
  groundTruth: (persona: Persona, materia: string) => Promise<GroundTruth>
  generar: (args: {
    persona: Persona
    materia: string
    groundTruth: GroundTruth
    quizIndex: number
    preguntas: number
  }) => Promise<{ questions: Question[]; costUsd: number }>
  /** Sin evaluador: sólo generación + lint. */
  evaluar?: Evaluador
  budget: Budget
  log?: (mensaje: string) => void
  model?: string
  effort?: Effort
}

export interface OpcionesCorrida {
  cuestionarios: number
  preguntasPorCuestionario: number
  rotacion: number
}

export interface PreguntaEvaluada {
  /** Índice global dentro de la persona (el que usan los findings). */
  index: number
  cuestionario: number
  materia: string
  question: Question
  findings: Finding[]
}

export interface ResultadoPersona {
  persona: Persona
  materias: string[]
  preguntas: PreguntaEvaluada[]
  /** Findings con índice global. */
  findings: Finding[]
  resumenes: string[]
  costoGeminiUsd: number
  costoClaudeUsd: number
  descartados: number
  dimensionsEvaluated: LlmDimension[]
  errores: string[]
  modo: ModoEvaluador
  /** Evaluador externo (si lo hubo): para rotular el modelo del reporte. */
  evaluadorExterno?: string
  /** El techo de gasto cortó la persona a medias. */
  cortadaPorTecho: boolean
  cuestionariosGenerados: number
  cuestionariosPedidos: number
}

/** Lint por materia (el lint la necesita) con los índices ya desplazados al global. */
export function lintConIndices(
  persona: Persona,
  questions: Question[],
  materiaDeCadaPregunta: string[],
  offset = 0
): Finding[] {
  const out: Finding[] = []
  const materias = [...new Set(materiaDeCadaPregunta)]
  for (const materia of materias) {
    const locales = questions.map((_, i) => i).filter((i) => materiaDeCadaPregunta[i] === materia)
    const hallazgos = lintQuestions(
      locales.map((i) => questions[i]),
      { nivel: persona.nivel, grado: persona.grado, materia }
    )
    for (const h of hallazgos) out.push({ ...h, questionIndex: offset + locales[h.questionIndex] })
  }
  return out
}

/** Qué temas pide el cuestionario `quizIndex`: rota por unidades y avanza de a dos temas. */
export function temasDelCuestionario(groundTruth: GroundTruth, quizIndex: number, cantidad = 2): { unidad: string; temas: string[] } {
  const unidades = groundTruth.units.filter((u) => u.topics.length > 0 || u.name)
  if (unidades.length === 0) return { unidad: '', temas: [] }
  const unidad = unidades[quizIndex % unidades.length]
  const nombres = unidad.topics.length > 0 ? unidad.topics.map((t) => t.name) : [unidad.name]
  const vuelta = Math.floor(quizIndex / unidades.length)
  const temas = Array.from({ length: Math.min(cantidad, nombres.length) }, (_, k) => nombres[(vuelta * cantidad + k) % nombres.length])
  return { unidad: unidad.name, temas: [...new Set(temas)] }
}

export async function correrPersona(persona: Persona, opciones: OpcionesCorrida, deps: DepsCorrida): Promise<ResultadoPersona> {
  const log = deps.log ?? (() => {})
  const materias = materiasParaCorrida(persona, opciones.rotacion)
  const resultado: ResultadoPersona = {
    persona,
    materias,
    preguntas: [],
    findings: [],
    resumenes: [],
    costoGeminiUsd: 0,
    costoClaudeUsd: 0,
    descartados: 0,
    dimensionsEvaluated: dimensionsForPersona(persona),
    errores: [],
    modo: deps.evaluar ? 'claude' : 'ninguno',
    cortadaPorTecho: false,
    cuestionariosGenerados: 0,
    cuestionariosPedidos: opciones.cuestionarios,
  }

  const programas = new Map<string, GroundTruth>()
  for (const materia of materias) programas.set(materia, await deps.groundTruth(persona, materia))

  for (let q = 0; q < opciones.cuestionarios; q++) {
    const materia = materias[q % materias.length]
    const groundTruth = programas.get(materia) as GroundTruth
    let questions: Question[]
    try {
      const gen = await deps.generar({ persona, materia, groundTruth, quizIndex: q, preguntas: opciones.preguntasPorCuestionario })
      questions = gen.questions
      resultado.costoGeminiUsd += gen.costUsd
      deps.budget.add(gen.costUsd, `generación ${persona.id} #${q + 1}`)
    } catch (error) {
      if (error instanceof BudgetExceededError) {
        resultado.cortadaPorTecho = true
        resultado.errores.push(error.message.split('\n')[0])
        break
      }
      // Lo gastado en un intento fallido también cuenta (el generador lo adjunta al error).
      const perdido = (error as { costUsd?: number }).costUsd ?? 0
      resultado.costoGeminiUsd += perdido
      try {
        deps.budget.add(perdido, `generación fallida ${persona.id} #${q + 1}`)
      } catch (e) {
        if (e instanceof BudgetExceededError) {
          resultado.cortadaPorTecho = true
          resultado.errores.push(e.message.split('\n')[0])
          break
        }
      }
      resultado.errores.push(`cuestionario ${q + 1} (${materia}): no se generó — ${mensaje(error)}`)
      log(`  ✘ cuestionario ${q + 1}/${opciones.cuestionarios}: ${mensaje(error)}`)
      continue
    }
    if (questions.length === 0) {
      resultado.errores.push(`cuestionario ${q + 1} (${materia}): vino vacío`)
      continue
    }
    resultado.cuestionariosGenerados++

    const offset = resultado.preguntas.length
    const lint = lintConIndices(persona, questions, questions.map(() => materia), offset)
    let delModelo: Finding[] = []

    if (deps.evaluar) {
      try {
        const r = await deps.evaluar({ persona, materia, groundTruth, questions, model: deps.model, effort: deps.effort })
        delModelo = r.findings.map((f) => ({ ...f, questionIndex: f.questionIndex + offset }))
        resultado.resumenes.push(`[cuestionario ${q + 1} · ${materia}] ${r.summary}`)
        resultado.costoClaudeUsd += r.costUsd
        resultado.descartados += r.droppedFindings
        deps.budget.add(r.costUsd, `evaluación ${persona.id} #${q + 1}`)
      } catch (error) {
        if (error instanceof BudgetExceededError) {
          // La evaluación ya se pagó: se conserva lo que se alcanzó a medir de este cuestionario y se corta.
          resultado.cortadaPorTecho = true
          resultado.errores.push(error.message.split('\n')[0])
        } else if (error instanceof ClaveRechazadaError) {
          throw error
        } else {
          resultado.errores.push(`cuestionario ${q + 1} (${materia}): no se evaluó — ${mensaje(error)}`)
        }
      }
    }

    questions.forEach((question, i) => {
      resultado.preguntas.push({ index: offset + i, cuestionario: q + 1, materia, question, findings: [] })
    })
    for (const f of [...lint, ...delModelo]) {
      resultado.findings.push(f)
      resultado.preguntas[f.questionIndex]?.findings.push(f)
    }
    log(`  ✔ cuestionario ${q + 1}/${opciones.cuestionarios} (${materia}): ${questions.length} preguntas · ${lint.length} del lint · ${delModelo.length} del evaluador`)
    if (resultado.cortadaPorTecho) break
  }

  return resultado
}

function mensaje(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).split('\n')[0].slice(0, 200)
}

/** El reporte de `report.ts` de una persona. Sin evaluador el modelo se rotula como tal. */
export function reporteDePersona(r: ResultadoPersona, modeloEvaluador: string, effort: string): QaReport {
  const rotulo =
    r.modo === 'externo'
      ? `externo:${r.evaluadorExterno ?? 'agente-externo'}`
      : r.modo === 'ninguno'
        ? 'none (sin evaluador: sólo lint)'
        : r.modo === 'simulado'
          ? 'simulado (no es un juicio de calidad)'
          : modeloEvaluador
  const aviso =
    r.modo === 'externo'
      ? `EVALUADOR EXTERNO (${r.evaluadorExterno ?? 'agente-externo'}): los hallazgos del modelo los puso otro agente leyendo el JSON a ciegas, no la API de Claude.`
      : r.modo === 'ninguno'
        ? 'SIN EVALUADOR: sólo hay hallazgos del lint determinista; no se midió adecuación, corrección ni distractores.'
        : r.modo === 'simulado'
          ? 'SIMULADO: los datos son de mentira.'
          : ''
  const cuerpo = r.resumenes.length > 0 ? r.resumenes.join('\n') : 'Sin resumen del evaluador.'
  return buildReport({
    persona: r.persona.id,
    kind: 'run',
    findings: r.findings,
    summary: [aviso, cuerpo].filter(Boolean).join('\n\n'),
    model: rotulo,
    effort,
    questionCount: r.preguntas.length,
    dimensionsEvaluated: r.modo === 'ninguno' ? [] : r.dimensionsEvaluated,
    evidenceCounts: { real: 0, synthetic: 0 },
    costUsd: r.costoGeminiUsd + r.costoClaudeUsd,
    droppedFindings: r.descartados,
  })
}

/**
 * El resultado de una persona a partir de lo que devolvió un evaluador externo: las preguntas salen del propio
 * archivo (no se regenera nada), el lint se corre acá y los hallazgos del evaluador entran como source 'model'.
 */
export function resultadoDesdeImportado(h: HallazgosImportados, evaluadorExterno: string): ResultadoPersona {
  const persona = personaById(h.persona)
  const archivo = h.archivo as Partial<ArchivoCiego>
  const questions = (archivo.preguntas ?? []) as Question[]
  if (questions.length === 0) {
    throw new Error('El archivo de "' + h.persona + '" no trae preguntas: importá el JSON a ciegas completo.')
  }
  const materias = archivo.materiaDeCadaPregunta ?? questions.map(() => persona.materias[0])
  const cuestionariosDe = archivo.cuestionarioDeCadaPregunta ?? questions.map(() => 1)
  const findings = [...lintConIndices(persona, questions, materias), ...h.findings]
  return {
    persona,
    materias: [...new Set(materias)],
    preguntas: questions.map((question, index) => ({
      index,
      cuestionario: cuestionariosDe[index] ?? 1,
      materia: materias[index],
      question,
      findings: findings.filter((f) => f.questionIndex === index),
    })),
    findings,
    resumenes: h.summary ? [h.summary] : [],
    costoGeminiUsd: 0,
    costoClaudeUsd: 0,
    descartados: h.descartados,
    dimensionsEvaluated: dimensionsForPersona(persona),
    errores:
      h.descartados > 0
        ? [h.descartados + ' hallazgo(s) del evaluador externo descartado(s): pregunta inexistente o dimensión que no aplica.']
        : [],
    modo: 'externo',
    evaluadorExterno,
    cortadaPorTecho: false,
    cuestionariosGenerados: new Set(cuestionariosDe).size,
    cuestionariosPedidos: new Set(cuestionariosDe).size,
  }
}
