import { describe, expect, it } from 'vitest'
import { personaById } from '../../../lib/qa/personas'
import type { Finding } from '../../../lib/qa/rubric'
import type { CalibrationScore } from '../../../lib/qa/calibration'
import type { Question } from '../../../lib/types'
import { leerClaves, CLAVES_DE_IA } from './entorno'
import { gateDe } from './calibracion-run'
import { preguntaEnMarkdown, renderizarInforme, type DatosInforme } from './informe-md'
import type { PreguntaEvaluada, ResultadoPersona } from './orquestador'

const base = { topic: 't', topicName: 'Tema', explanation: '' }
const mcq = (texto: string, explanation = ''): Question =>
  ({ ...base, explanation, id: 'q', type: 'multiple_choice', question: texto, options: ['A', 'B | C', 'D'], correctAnswer: 1 }) as Question

const hallazgo = (over: Partial<Finding>): Finding =>
  ({ dimension: 'correccion_matematica', severity: 'major', questionIndex: 0, justification: 'x', source: 'model', ...over }) as Finding

function persona(over: Partial<ResultadoPersona> = {}): ResultadoPersona {
  return {
    persona: personaById('primario-inicial-matematica'),
    materias: ['Matemática'],
    preguntas: [],
    findings: [],
    resumenes: [],
    costoGeminiUsd: 0,
    costoClaudeUsd: 0,
    descartados: 0,
    dimensionsEvaluated: [],
    errores: [],
    modo: 'claude',
    cortadaPorTecho: false,
    cuestionariosGenerados: 0,
    cuestionariosPedidos: 0,
    ...over,
  }
}
const datos = (personas: ResultadoPersona[], over: Partial<DatosInforme> = {}): DatosInforme => ({
  fecha: '2026-11-30',
  modo: 'simulado',
  modeloGenerador: 'gen',
  modeloEvaluador: 'eval',
  calibracion: null,
  personas,
  gastoGeminiUsd: 0.01,
  gastoClaudeUsd: 0,
  topeUsd: 15,
  ...over,
})
const pe = (index: number, q: Question, findings: Finding[]): PreguntaEvaluada => ({ index, cuestionario: 1, materia: 'Matemática', question: q, findings })

describe('renderizarInforme', () => {
  it('con 0 preguntas no divide por cero: porcentajes con raya y sin NaN', () => {
    const md = renderizarInforme(datos([persona()]))
    expect(md).not.toMatch(/NaN|Infinity/)
    expect(md).toMatch(/\| 0 \| 0 \| 0 \| 0 \| — \| — \|/)
    expect(md).toContain('_Ninguna pregunta con hallazgos._')
  })

  it('sin personas: sigue siendo un informe válido', () => {
    const md = renderizarInforme(datos([]))
    expect(md).toContain('# Calidad de las preguntas — 2026-11-30')
    expect(md).not.toMatch(/NaN/)
  })

  it('persona sin hallazgos: 100% sin hallazgos y sin ejemplos', () => {
    const r = persona({ preguntas: [pe(0, mcq('¿1+1?'), []), pe(1, mcq('¿2+2?'), [])], cuestionariosGenerados: 1, cuestionariosPedidos: 1 })
    const md = renderizarInforme(datos([r]))
    expect(md).toContain('100% | 100%')
    expect(md).toContain('_Ninguna pregunta con hallazgos._')
  })

  it('los pipes del texto de la persona no rompen las tablas', () => {
    const p = persona()
    p.persona = { ...p.persona, label: 'Ana | Primario' }
    const md = renderizarInforme(datos([p]))
    const fila = md.split('\n').find((l) => l.startsWith('| Ana'))!
    expect(fila).toBeDefined()
    expect(fila).not.toContain('Ana | Primario')
    const cabecera = md.split('\n').find((l) => l.startsWith('| Persona | Cuestionarios'))!
    expect(fila.split('|').length).toBe(cabecera.split('|').length)
  })

  it('la pregunta con pipes y saltos de línea se muestra completa dentro de una cita', () => {
    const q = mcq('Línea 1 | con pipe\nLínea 2', 'Porque sí\nsegunda línea')
    const md = renderizarInforme(datos([persona({ preguntas: [pe(0, q, [hallazgo({})])], findings: [hallazgo({})], cuestionariosGenerados: 1, cuestionariosPedidos: 1 })]))
    expect(md).toContain('> **multiple_choice** — Línea 1 | con pipe\n> Línea 2')
    expect(md).toContain('> - **(correcta)** B | C')
    expect(md).toContain('> Explicación: Porque sí segunda línea')
  })

  it('los ejemplos van de más grave a menos y respetan el máximo', () => {
    const pregs = [
      pe(0, mcq('menor'), [hallazgo({ severity: 'minor', questionIndex: 0 })]),
      pe(1, mcq('critica'), [hallazgo({ severity: 'critical', questionIndex: 1 })]),
      pe(2, mcq('mayor'), [hallazgo({ severity: 'major', questionIndex: 2 })]),
    ]
    const r = persona({ preguntas: pregs, findings: pregs.flatMap((p) => p.findings), cuestionariosGenerados: 1, cuestionariosPedidos: 1 })
    const md = renderizarInforme(datos([r], { ejemplosPorPersona: 2 }))
    expect(md.indexOf('critica')).toBeGreaterThan(-1)
    expect(md.indexOf('critica')).toBeLessThan(md.indexOf('mayor'))
    expect(md).not.toContain('— menor')
  })

  it('marca el corte por techo de gasto y lista los errores', () => {
    const md = renderizarInforme(datos([persona({ cortadaPorTecho: true, errores: ['falló X'] })]))
    expect(md).toContain('Se cortó por el techo de gasto')
    expect(md).toContain('- falló X')
  })

  it('modo sin evaluador: las dimensiones del modelo quedan en raya, no en 0', () => {
    const md = renderizarInforme(datos([persona({ modo: 'ninguno', dimensionsEvaluated: [] })]))
    const fila = md.split('\n').find((l) => l.startsWith('| Alumno de 1'))
    // la primera fila con la persona es la de severidades; la de dimensiones es la última tabla
    const filas = md.split('\n').filter((l) => l.startsWith('| Alumno de 1'))
    expect(fila).toBeDefined()
    expect(filas[1]).toContain('—')
  })
})

describe('preguntaEnMarkdown', () => {
  it('numérica sin tolerancia lo dice', () => {
    const q = { ...base, id: 'n', type: 'numeric', question: '¿?', correctAnswer: 4 } as Question
    expect(preguntaEnMarkdown(q)).toContain('(sin tolerancia)')
  })
  it('un tipo desconocido no tira y se corta a 300 caracteres de JSON', () => {
    const q = { ...base, id: 'x', type: 'matching', question: '¿?', pares: 'z'.repeat(1000) } as unknown as Question
    const md = preguntaEnMarkdown(q)
    expect(md).toContain('tipo matching')
    expect(md.length).toBeLessThan(500)
  })
})

describe('leerClaves', () => {
  it('lee con comillas simples, dobles y espacios alrededor del igual', () => {
    const r = leerClaves(`GOOGLE_GENERATIVE_AI_API_KEY="abc"\nANTHROPIC_API_KEY = 'def' \n`)
    expect(r).toEqual({ GOOGLE_GENERATIVE_AI_API_KEY: 'abc', ANTHROPIC_API_KEY: 'def' })
  })
  it('ignora líneas vacías, comentarios, CRLF y claves vacías', () => {
    const r = leerClaves(`\r\n# comentario\r\nANTHROPIC_API_KEY=\r\n\r\nAI_GATEWAY_API_KEY=gw\r\n`)
    expect(r).toEqual({ AI_GATEWAY_API_KEY: 'gw' })
  })
  it('nunca devuelve claves fuera de la lista (DATABASE_URL, secretos de auth)', () => {
    const r = leerClaves('DATABASE_URL=postgres://x\nAUTH_SECRET=s\nANTHROPIC_API_KEY=k\n')
    expect(Object.keys(r)).toEqual(['ANTHROPIC_API_KEY'])
    expect(JSON.stringify(r)).not.toContain('postgres')
  })
  it('respeta una lista propia de claves y un texto vacío da {}', () => {
    expect(leerClaves('FOO=1\nBAR=2', ['FOO'])).toEqual({ FOO: '1' })
    expect(leerClaves('')).toEqual({})
  })
  it('la lista por defecto no incluye la base', () => {
    expect(CLAVES_DE_IA.some((k) => /DATABASE|AUTH/.test(k))).toBe(false)
  })
})

describe('gateDe', () => {
  const score = (over: Partial<CalibrationScore> = {}): CalibrationScore => ({
    persona: 'x',
    recallReal: 1,
    precisionReal: 1,
    recallSynthetic: 1,
    precisionSynthetic: 1,
    counts: { realBad: 0, realGood: 5, syntheticBad: 0, syntheticGood: 0 },
    lintFalsePositives: 0,
    outcomes: [],
    ...over,
  })
  const CONTROL = 'control-secundario-matematica'
  const NORMAL = 'primario-inicial-matematica'

  it('la persona de control sin casos malos pasa si calla donde corresponde', () => {
    expect(gateDe(CONTROL, score(), 0.9).passed).toBe(true)
  })
  it('una persona normal sin casos malos reales NO pasa', () => {
    const g = gateDe(NORMAL, score(), 0.9)
    expect(g.passed).toBe(false)
    expect(g.reasons.join(' ')).toMatch(/Sin casos reales conocidos como malos/)
  })
  it('el control falla si la precisión es baja', () => {
    expect(gateDe(CONTROL, score({ precisionReal: 0.5 }), 0.9).passed).toBe(false)
  })
  it('el control falla si el lint marca un caso bueno', () => {
    expect(gateDe(CONTROL, score({ lintFalsePositives: 1 }), 0.9).passed).toBe(false)
  })
  it('el control sin ningún caso bueno real tampoco pasa (no hay evidencia de silencio)', () => {
    expect(gateDe(CONTROL, score({ counts: { realBad: 0, realGood: 0, syntheticBad: 0, syntheticGood: 0 } }), 0.9).passed).toBe(false)
  })
  it('una persona normal con recall < 1 no pasa', () => {
    const g = gateDe(NORMAL, score({ recallReal: 0.5, counts: { realBad: 2, realGood: 5, syntheticBad: 0, syntheticGood: 0 }, outcomes: [] }), 0.9)
    expect(g.passed).toBe(false)
  })
})
