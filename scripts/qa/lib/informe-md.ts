/**
 * El informe legible de una corrida de `run-agents.ts`: `docs/calidad/qa-<fecha>.md`.
 *
 * Tabla por persona (preguntas, hallazgos por severidad y por dimensión, % de
 * preguntas sin hallazgos) y, por persona, ejemplos con la pregunta completa.
 * Sin datos personales: las preguntas las generó el modelo, no vienen de alumnos.
 */
import type { Question } from '../../../lib/types'
import { LLM_DIMENSIONS, compareSeverity, type Finding } from '../../../lib/qa/rubric'
import { countBySeverity } from '../../../lib/qa/report'
import type { ResultadoCalibracion } from './calibracion-run'
import type { ResultadoPersona } from './orquestador'

export interface DatosInforme {
  fecha: string
  /** Texto corto del modo: «completo (Claude)», «sin evaluador», «simulado», «evaluador externo». */
  modo: string
  modeloGenerador: string
  modeloEvaluador: string
  calibracion: ResultadoCalibracion[] | null
  calibracionNota?: string
  personas: ResultadoPersona[]
  gastoGeminiUsd: number
  gastoClaudeUsd: number
  topeUsd: number
  ejemplosPorPersona?: number
  advertencias?: string[]
}

const celda = (texto: string) => texto.replace(/\|/g, '/').replace(/\r?\n/g, ' ')
const pct = (n: number, d: number) => (d === 0 ? '—' : `${Math.round((n / d) * 100)}%`)
const usd = (n: number) => `USD ${n.toFixed(4)}`

/** La pregunta completa, legible: enunciado, opciones con la correcta marcada, respuesta y explicación. */
export function preguntaEnMarkdown(q: Question): string {
  const lineas: string[] = [`> **${q.type}** — ${q.question.replace(/\r?\n/g, '\n> ')}`]
  const anyQ = q as unknown as Record<string, unknown>
  if (q.type === 'multiple_choice') {
    q.options.forEach((o, i) => lineas.push(`> - ${i === q.correctAnswer ? '**(correcta)** ' : ''}${o}`))
  } else if (q.type === 'true_false') {
    lineas.push(`> Respuesta: ${q.correctAnswer ? 'Verdadero' : 'Falso'}`)
  } else if (q.type === 'numeric') {
    lineas.push(`> Respuesta: ${q.correctAnswer}${q.tolerance != null ? ` (tolerancia ${q.tolerance})` : ' (sin tolerancia)'}`)
  } else if (q.type === 'short_answer') {
    lineas.push(`> Respuestas aceptadas: ${q.acceptedAnswers.join(' / ')}`)
  } else {
    lineas.push(`> (tipo ${q.type}: ${JSON.stringify(anyQ).slice(0, 300)})`)
  }
  if (q.explanation) lineas.push(`> Explicación: ${q.explanation.replace(/\r?\n/g, ' ')}`)
  return lineas.join('\n')
}

function estadisticas(r: ResultadoPersona) {
  const porSeveridad = countBySeverity(r.findings)
  const sinHallazgos = r.preguntas.filter((p) => p.findings.length === 0).length
  const sinGraves = r.preguntas.filter((p) => !p.findings.some((f) => f.severity !== 'minor')).length
  const porDimension: Record<string, number> = {}
  for (const f of r.findings) porDimension[f.dimension] = (porDimension[f.dimension] ?? 0) + 1
  return { porSeveridad, sinHallazgos, sinGraves, porDimension, total: r.preguntas.length }
}

function ejemplos(r: ResultadoPersona, max: number): string {
  const ordenadas = r.preguntas
    .filter((p) => p.findings.length > 0)
    .map((p) => ({ p, peor: [...p.findings].sort((a, b) => compareSeverity(a.severity, b.severity))[0] }))
    .sort((a, b) => compareSeverity(a.peor.severity, b.peor.severity) || a.p.index - b.p.index)
    .slice(0, max)
  if (ordenadas.length === 0) return '_Ninguna pregunta con hallazgos._\n'
  return (
    ordenadas
      .map(({ p }) => {
        const hs = [...p.findings]
          .sort((a, b) => compareSeverity(a.severity, b.severity))
          .map((f: Finding) => `- **${f.severity}** · ${f.dimension} · ${f.source === 'lint' ? 'lint' : 'evaluador'}: ${f.justification}`)
        return `**Pregunta ${p.index + 1}** (cuestionario ${p.cuestionario}, ${p.materia})\n\n${preguntaEnMarkdown(p.question)}\n\n${hs.join('\n')}\n`
      })
      .join('\n') + '\n'
  )
}

export function renderizarInforme(d: DatosInforme): string {
  const L: string[] = []
  L.push(`# Calidad de las preguntas — ${d.fecha}`)
  L.push('')
  L.push(`- **Modo:** ${d.modo}`)
  L.push(`- **Generador:** ${d.modeloGenerador} · **Evaluador:** ${d.modeloEvaluador}`)
  L.push(`- **Gasto:** Gemini ${usd(d.gastoGeminiUsd)} · Claude ${usd(d.gastoClaudeUsd)} · total ${usd(d.gastoGeminiUsd + d.gastoClaudeUsd)} (techo ${usd(d.topeUsd)})`)
  for (const a of d.advertencias ?? []) L.push(`- **Atención:** ${a}`)
  L.push('')

  if (d.calibracion) {
    L.push('## Calibración')
    L.push('')
    L.push(d.calibracionNota ?? '')
    L.push('')
    L.push('| Agente | Gate | Recall real | Precisión real | Lint sobre casos buenos |')
    L.push('|---|---|---|---|---|')
    for (const c of d.calibracion) {
      L.push(`| ${celda(c.label)} | ${c.passed ? 'pasa' : 'NO pasa'} | ${(c.score.recallReal * 100).toFixed(0)}% (${c.score.counts.realBad}) | ${(c.score.precisionReal * 100).toFixed(0)}% (${c.score.counts.realGood}) | ${c.score.lintFalsePositives} |`)
    }
    L.push('')
  }

  L.push('## Por persona')
  L.push('')
  L.push('| Persona | Cuestionarios | Preguntas | critical | major | minor | Sin hallazgos | Sin major ni critical |')
  L.push('|---|---|---|---|---|---|---|---|')
  for (const r of d.personas) {
    const e = estadisticas(r)
    L.push(
      `| ${celda(r.persona.label)} | ${r.cuestionariosGenerados}/${r.cuestionariosPedidos} | ${e.total} | ${e.porSeveridad.critical ?? 0} | ${e.porSeveridad.major ?? 0} | ${e.porSeveridad.minor ?? 0} | ${pct(e.sinHallazgos, e.total)} | ${pct(e.sinGraves, e.total)} |`
    )
  }
  L.push('')

  L.push('### Hallazgos por dimensión')
  L.push('')
  const dims = [...LLM_DIMENSIONS, 'higiene_formato']
  L.push(`| Persona | ${dims.join(' | ')} |`)
  L.push(`|---|${dims.map(() => '---').join('|')}|`)
  for (const r of d.personas) {
    const e = estadisticas(r)
    const aplica = new Set<string>([...r.dimensionsEvaluated, 'higiene_formato'])
    L.push(`| ${celda(r.persona.label)} | ${dims.map((x) => (aplica.has(x) && r.modo !== 'ninguno') || x === 'higiene_formato' ? String(e.porDimension[x] ?? 0) : '—').join(' | ')} |`)
  }
  L.push('')
  L.push('_«—» = dimensión que no se evaluó (no aplica al nivel o no hubo evaluador); 0 = se evaluó y no hubo hallazgos. `higiene_formato` la resuelve el lint._')
  L.push('')

  for (const r of d.personas) {
    const e = estadisticas(r)
    L.push(`## ${r.persona.label}`)
    L.push('')
    L.push(`${r.persona.nivel}, ${r.persona.grado} · materias: ${r.materias.join(', ')}${r.persona.carrera ? ` · ${r.persona.carrera}` : ''} · tipos: ${r.persona.questionTypes.join(', ')} · ${r.persona.difficulty}/${r.persona.mode}`)
    L.push('')
    L.push(`${e.total} preguntas en ${r.cuestionariosGenerados} cuestionario(s). Gasto: Gemini ${usd(r.costoGeminiUsd)}, Claude ${usd(r.costoClaudeUsd)}.${r.cortadaPorTecho ? ' **Se cortó por el techo de gasto.**' : ''}`)
    L.push('')
    if (r.errores.length > 0) {
      L.push('Problemas de la corrida:')
      for (const err of r.errores) L.push(`- ${err}`)
      L.push('')
    }
    if (r.resumenes.length > 0) {
      L.push('Resumen del evaluador:')
      for (const s of r.resumenes.slice(0, 5)) L.push(`> ${s.replace(/\r?\n/g, ' ')}`)
      L.push('')
    }
    L.push(`### Ejemplos (los más graves, con la pregunta completa)`)
    L.push('')
    L.push(ejemplos(r, d.ejemplosPorPersona ?? 3))
  }

  return `${L.join('\n').replace(/\n{3,}/g, '\n\n')}\n`
}
