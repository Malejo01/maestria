/**
 * AJ1 · el núcleo de run-agents con dependencias simuladas: cero red, cero base, USD 0.
 */
import { describe, expect, it } from 'vitest'
import { PERSONAS, personaById } from '../../../lib/qa/personas'
import { Budget } from './budget'
import { ClaveRechazadaError, type Evaluador } from './evaluator'
import { leerHallazgosImportados } from './externo'
import { renderizarInforme } from './informe-md'
import { correrPersona, lintConIndices, reporteDePersona, resultadoDesdeImportado, temasDelCuestionario, type DepsCorrida } from './orquestador'
import { evaluadorSimulado, generarSimulado, groundTruthSimulado } from './simulado'

const deps = (extra: Partial<DepsCorrida> = {}): DepsCorrida => ({
  groundTruth: async (p, m) => groundTruthSimulado(p, m),
  generar: async ({ persona, materia, quizIndex, preguntas }) => ({ questions: generarSimulado(persona, materia, quizIndex, preguntas), costUsd: 0 }),
  evaluar: evaluadorSimulado,
  budget: new Budget(2),
  ...extra,
})
const opciones = { cuestionarios: 2, preguntasPorCuestionario: 4, rotacion: 0 }

describe('correrPersona', () => {
  it('corre las cinco personas: preguntas globales, hallazgos renumerados y fuente por hallazgo', async () => {
    for (const persona of PERSONAS) {
      const r = await correrPersona(persona, opciones, deps())
      expect(r.preguntas).toHaveLength(8)
      expect(r.cuestionariosGenerados).toBe(2)
      expect(r.preguntas.map((p) => p.index)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
      // Todo hallazgo apunta a una pregunta que existe y quedó colgado de ella.
      for (const f of r.findings) {
        expect(f.questionIndex).toBeLessThan(8)
        expect(r.preguntas[f.questionIndex].findings).toContain(f)
      }
      // El evaluador simulado marca la pregunta 3 de cada cuestionario: en el segundo, índice global 7.
      const delModelo = r.findings.filter((f) => f.source === 'model').map((f) => f.questionIndex)
      expect(delModelo).toContain(3)
      expect(delModelo).toContain(7)
    }
  })

  it('el lint mira cada pregunta con su materia y renumera al global', () => {
    const persona = personaById('primario-docente-multimateria')
    const a = generarSimulado(persona, 'Matemática', 0, 4)
    const b = generarSimulado(persona, 'Lengua', 1, 4)
    const juntas = lintConIndices(persona, [...a, ...b], [...a.map(() => 'Matemática'), ...b.map(() => 'Lengua')])
    const separadas = [...lintConIndices(persona, a, a.map(() => 'Matemática')), ...lintConIndices(persona, b, b.map(() => 'Lengua'), 4)]
    expect(juntas.map((f) => `${f.questionIndex}:${f.dimension}:${f.severity}`).sort()).toEqual(
      separadas.map((f) => `${f.questionIndex}:${f.dimension}:${f.severity}`).sort()
    )
  })

  it('la persona multi-materia rota de a dos materias y las reparte entre los cuestionarios', async () => {
    const r = await correrPersona(personaById('primario-docente-multimateria'), { ...opciones, rotacion: 1 }, deps())
    expect(r.materias).toEqual(['Lengua', 'Ciencias Naturales'])
    expect(r.preguntas.filter((p) => p.cuestionario === 1).every((p) => p.materia === 'Lengua')).toBe(true)
    expect(r.preguntas.filter((p) => p.cuestionario === 2).every((p) => p.materia === 'Ciencias Naturales')).toBe(true)
  })

  it('sin evaluador: sólo lint, modo ninguno y el reporte lo dice', async () => {
    const r = await correrPersona(personaById('secundario-historia'), opciones, deps({ evaluar: undefined }))
    expect(r.modo).toBe('ninguno')
    expect(r.findings.every((f) => f.source === 'lint')).toBe(true)
    const rep = reporteDePersona(r, 'x', 'n/a')
    expect(rep.model).toMatch(/^none/)
    expect(rep.dimensionsEvaluated).toEqual([])
    expect(rep.summary).toMatch(/SIN EVALUADOR/)
  })

  it('un cuestionario que no se genera se anota y la corrida sigue', async () => {
    let n = 0
    const r = await correrPersona(personaById('secundario-lengua'), opciones, deps({
      generar: async (a) => {
        if (n++ === 0) throw new Error('insufficient_variety')
        return { questions: generarSimulado(a.persona, a.materia, a.quizIndex, a.preguntas), costUsd: 0 }
      },
    }))
    expect(r.cuestionariosGenerados).toBe(1)
    expect(r.errores[0]).toMatch(/no se generó.*insufficient_variety/)
    expect(r.preguntas).toHaveLength(4)
  })

  it('el techo de gasto corta la persona y lo marca (cuenta Gemini y Claude)', async () => {
    const caro: Evaluador = async (o) => ({ ...(await evaluadorSimulado(o)), costUsd: 0.6 })
    const r = await correrPersona(
      personaById('secundario-lengua'),
      { ...opciones, cuestionarios: 5 },
      deps({ evaluar: caro, budget: new Budget(1), generar: async (a) => ({ questions: generarSimulado(a.persona, a.materia, a.quizIndex, a.preguntas), costUsd: 0.1 }) })
    )
    expect(r.cortadaPorTecho).toBe(true)
    expect(r.cuestionariosGenerados).toBeLessThan(5)
    expect(r.costoClaudeUsd).toBeGreaterThan(0)
    expect(r.costoGeminiUsd).toBeGreaterThan(0)
  })

  it('lo gastado en una generación que falla también se suma al gasto y al techo', async () => {
    const budget = new Budget(2)
    const r = await correrPersona(personaById('secundario-lengua'), { ...opciones, cuestionarios: 1 }, deps({ budget, generar: async () => { throw Object.assign(new Error('boom'), { costUsd: 0.3 }) } }))
    expect(r.costoGeminiUsd).toBeCloseTo(0.3)
    expect(budget.totalUsd).toBeCloseTo(0.3)
    expect(r.errores[0]).toMatch(/boom/)
  })

  it('una clave rechazada frena todo (no se traga como un error de cuestionario)', async () => {
    const rechazada: Evaluador = async () => {
      throw new ClaveRechazadaError('AI Gateway')
    }
    await expect(correrPersona(personaById('secundario-lengua'), opciones, deps({ evaluar: rechazada }))).rejects.toBeInstanceOf(ClaveRechazadaError)
  })

  it('temasDelCuestionario rota por unidades y avanza los temas', () => {
    const gt = groundTruthSimulado(personaById('secundario-lengua'), 'Lengua')
    const t0 = temasDelCuestionario(gt, 0)
    const t1 = temasDelCuestionario(gt, 1)
    const t2 = temasDelCuestionario(gt, 2)
    expect(t0.unidad).not.toBe(t1.unidad)
    expect(t0.unidad).toBe(t2.unidad)
    expect(t0.temas.length).toBeGreaterThan(0)
  })
})

describe('importar hallazgos al informe', () => {
  it('las preguntas salen del archivo, el lint se suma y el modelo se rotula como externo', async () => {
    const persona = personaById('secundario-historia')
    const preguntas = generarSimulado(persona, 'Historia', 0, 6)
    const archivo = {
      persona: persona.id,
      preguntas,
      materiaDeCadaPregunta: preguntas.map(() => 'Historia'),
      cuestionarioDeCadaPregunta: preguntas.map(() => 1),
      findings: [{ dimension: 'calidad_distractores', severity: 'major', questionIndex: 0, justification: 'Relleno.' }],
      summary: 'Resumen del externo.',
    }
    const [h] = leerHallazgosImportados(archivo, { personaPorId: personaById, cantidadDePreguntas: () => preguntas.length })
    const r = resultadoDesdeImportado(h, 'agente-x')
    expect(r.modo).toBe('externo')
    expect(r.preguntas).toHaveLength(6)
    expect(r.findings.filter((f) => f.source === 'model')).toHaveLength(1)
    const rep = reporteDePersona(r, 'no-se-usa', 'n/a')
    expect(rep.model).toBe('externo:agente-x')
    expect(rep.summary).toMatch(/EVALUADOR EXTERNO/)
  })

  it('un archivo sin preguntas no se puede importar', () => {
    const [h] = leerHallazgosImportados({ persona: 'secundario-historia', findings: [], summary: 'x' }, { personaPorId: personaById, cantidadDePreguntas: () => 0 })
    expect(() => resultadoDesdeImportado(h, 'x')).toThrow(/preguntas/)
  })
})

describe('informe markdown', () => {
  it('tabla por persona, ejemplo con la pregunta completa y sin romperse con pipes', async () => {
    const r = await correrPersona(personaById('primario-inicial-matematica'), opciones, deps())
    r.preguntas[0].question = { ...r.preguntas[0].question, question: 'Pregunta con | pipe' }
    const md = renderizarInforme({
      fecha: '2026-11-30',
      modo: 'simulado',
      modeloGenerador: 'g',
      modeloEvaluador: 'e',
      calibracion: null,
      personas: [r],
      gastoGeminiUsd: 0.01,
      gastoClaudeUsd: 0.02,
      topeUsd: 2,
    })
    expect(md).toContain('| Persona | Cuestionarios | Preguntas | critical | major | minor | Sin hallazgos |')
    expect(md).toContain('Pregunta con | pipe')
    expect(md).toContain('**(correcta)**')
    expect(md).toContain('USD 0.0100')
    // Las filas de las tablas no se parten por el contenido.
    for (const linea of md.split('\n').filter((l) => l.startsWith('| Alumno'))) expect(linea.split(' | ').length).toBeGreaterThan(5)
  })

  it('una persona sin preguntas ni hallazgos no rompe el informe', async () => {
    const r = await correrPersona(personaById('secundario-lengua'), { ...opciones, cuestionarios: 1 }, deps({ generar: async () => ({ questions: [], costUsd: 0 }) }))
    const md = renderizarInforme({ fecha: 'f', modo: 'm', modeloGenerador: 'g', modeloEvaluador: 'e', calibracion: null, personas: [r], gastoGeminiUsd: 0, gastoClaudeUsd: 0, topeUsd: 1 })
    expect(md).toContain('Ninguna pregunta con hallazgos')
    expect(md).toContain('| 0/1 | 0 |')
  })
})
