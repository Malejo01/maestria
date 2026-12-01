/**
 * Piezas falsas para `--simulado`: generador, evaluador y currículum de mentira.
 *
 * Cuestan USD 0, no tocan la red ni la base y son deterministas, así que sirven
 * para comprobar el cableado de `run-agents.ts` (personas, lint, calibración,
 * informe) sin gastar. Lo que producen NO es un dato de calidad: los informes
 * simulados no se escriben en `docs/calidad/` como si lo fueran.
 */
import type { Question, QuestionType } from '../../../lib/types'
import type { Persona } from '../../../lib/qa/personas'
import { dimensionsForPersona } from '../../../lib/qa/personas'
import type { CalibrationCase } from '../../../lib/qa/calibration'
import type { Finding, LlmDimension, Severity } from '../../../lib/qa/rubric'
import { LLM_DIMENSIONS } from '../../../lib/qa/rubric'
import type { GroundTruth } from './curriculum-ground-truth'
import type { Evaluador, EvaluateOptions, EvaluationResult } from './evaluator'

export function groundTruthSimulado(persona: Persona, materia: string): GroundTruth {
  const units = [
    { name: 'Unidad simulada 1', topics: [{ name: 'Tema simulado A' }, { name: 'Tema simulado B' }] },
    { name: 'Unidad simulada 2', topics: [{ name: 'Tema simulado C' }, { name: 'Tema simulado D' }] },
  ]
  return {
    text: `PROGRAMA SIMULADO — ${persona.nivel}, ${persona.grado}, ${materia}\n${units
      .map((u) => `### ${u.name}\n${u.topics.map((t) => `  - ${t.name}`).join('\n')}`)
      .join('\n')}`,
    unitCount: units.length,
    hasProfessionalContext: persona.nivel === 'Superior',
    units,
  }
}

const base = (id: string, topicName: string, question: string) => ({
  id,
  topic: 't1',
  topicName,
  question,
  explanation: 'Explicación simulada.',
})

/** `n` preguntas de los tipos de la persona, con algún defecto de formato a propósito para que el lint tenga qué marcar. */
export function generarSimulado(persona: Persona, materia: string, quizIndex: number, n: number): Question[] {
  const out: Question[] = []
  for (let i = 0; i < n; i++) {
    const type: QuestionType = persona.questionTypes[(quizIndex + i) % persona.questionTypes.length]
    const id = `sim-${quizIndex}-${i}`
    const tema = `Tema simulado ${String.fromCharCode(65 + ((quizIndex + i) % 4))}`
    const enunciado = `(${materia}) Pregunta simulada ${quizIndex}.${i}`
    if (type === 'multiple_choice') {
      out.push({
        ...base(id, tema, `${enunciado}: ¿cuál es la correcta?`),
        type,
        options: ['Opción uno', 'Opción dos', 'Opción tres', 'Opción cuatro'],
        correctAnswer: (quizIndex + i) % 4,
      })
    } else if (type === 'true_false') {
      // Cada tanda trae un «Es verdadero que…»: la regla del lint lo marca como major.
      const adelanta = i === 1
      out.push({
        ...base(id, tema, adelanta ? `Es verdadero que ${enunciado.toLowerCase()}.` : `${enunciado}: ¿verdadero o falso?`),
        type,
        correctAnswer: true,
      })
    } else if (type === 'numeric') {
      // Una no entera sin tolerancia por tanda: el lint la marca.
      out.push({ ...base(id, tema, `${enunciado}: ¿cuánto vale?`), type, correctAnswer: i === 0 ? 0.75 : 4 } as Question)
    } else if (type === 'short_answer') {
      out.push({ ...base(id, tema, `${enunciado}: explicá brevemente.`), type, acceptedAnswers: ['respuesta simulada'] })
    } else {
      out.push({ ...base(id, tema, `${enunciado}: ¿verdadero o falso?`), type: 'true_false', correctAnswer: false })
    }
  }
  return out
}

const SIN_USO = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 }

function resultado(persona: Persona, findings: Finding[], summary: string): EvaluationResult {
  return {
    findings,
    summary,
    dimensionsEvaluated: dimensionsForPersona(persona),
    droppedFindings: 0,
    costUsd: 0,
    usage: { ...SIN_USO },
  }
}

/** Evaluador falso para las corridas: marca poco y siempre lo mismo para las mismas preguntas. */
export const evaluadorSimulado: Evaluador = async (options: EvaluateOptions) => {
  const dims = dimensionsForPersona(options.persona)
  const findings: Finding[] = []
  options.questions.forEach((q, index) => {
    if (index % 4 === 3) {
      findings.push({ dimension: 'adecuacion_nivel', severity: 'minor', questionIndex: index, justification: 'Hallazgo simulado de redacción.', source: 'model' })
    }
    if (q.type === 'multiple_choice' && index % 5 === 0 && dims.includes('calidad_distractores')) {
      findings.push({ dimension: 'calidad_distractores', severity: 'major', questionIndex: index, justification: 'Distractor simulado de relleno.', source: 'model' })
    }
  })
  return resultado(options.persona, findings, 'Evaluación SIMULADA: no es un juicio de calidad.')
}

/**
 * Evaluador «oráculo» para calibrar en simulado: mira lo que el fixture espera y lo devuelve. Prueba el cableado
 * (puntaje, gate, informe), nunca la rúbrica: la rúbrica sólo se mide con Claude o con un evaluador externo.
 */
export function evaluadorOraculo(cases: CalibrationCase[]): Evaluador {
  return async (options: EvaluateOptions) => {
    const findings: Finding[] = []
    options.questions.forEach((q, index) => {
      const c = cases.find((candidate) => candidate.persona === options.persona.id && candidate.question.question === q.question)
      const esperado = c?.expected
      if (esperado && (LLM_DIMENSIONS as readonly string[]).includes(esperado.dimension)) {
        findings.push({
          dimension: esperado.dimension as LlmDimension,
          severity: esperado.minSeverity as Severity,
          questionIndex: index,
          justification: 'Hallazgo simulado (oráculo del fixture).',
          source: 'model',
        })
      }
    })
    return resultado(options.persona, findings, 'Calibración SIMULADA con oráculo: sólo prueba el cableado.')
  }
}
