import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Tanda AS · AS0 — el verificador de claves dentro de la generación en vivo, con la IA simulada.
 */
const { generateObject, generateText, modeloPara } = vi.hoisted(() => ({
  generateObject: vi.fn(),
  generateText: vi.fn(),
  modeloPara: vi.fn(),
}))

vi.mock('ai', () => ({ generateObject, generateText }))
vi.mock('@ai-sdk/google', () => ({ createGoogleGenerativeAI: () => () => 'modelo-simulado' }))
vi.mock('@/lib/db', () => ({ sql: vi.fn(async () => []) }))
vi.mock('@/lib/observability', () => ({ captureAiSchemaFailure: vi.fn(), captureRouteFailure: vi.fn() }))
vi.mock('@/lib/modelos-ia', () => ({ modeloPara, verificadorApagado: () => false, opcionesDeEsfuerzo: () => ({}) }))

import { generateQuiz, type MotivoDeDescarte, type QuizRequestParams } from './quiz-generation'
import type { Llamar } from './verificar-pregunta'

const TEMAS = [{ id: 't1', name: 'Oferta y demanda' }]
const PALABRAS = ['alfa', 'beta', 'gamma', 'delta', 'epsilon', 'zeta', 'eta', 'theta', 'iota', 'kappa', 'lambda', 'mu', 'nu', 'xi', 'omicron', 'pi', 'rho', 'sigma', 'tau', 'upsilon']
let contador = 0

/** Una opción múltiple cuya clave es la opción 1 (texto sin números para que la dedup no las confunda). */
function pregunta(): Record<string, unknown> {
  const n = contador++
  const w = `${PALABRAS[n % PALABRAS.length]}${PALABRAS[Math.floor(n / PALABRAS.length) % PALABRAS.length]}`
  return {
    id: `x${n}`,
    topic: 't1',
    topicName: 'Oferta y demanda',
    type: 'multiple_choice',
    question: `Describí el concepto ${w}`,
    options: [`Uno ${w}`, `Dos ${w}`, `Tres ${w}`, `Cuatro ${w}`],
    correctAnswer: 1,
    explanation: `Porque ${w}.`,
  }
}

const params = (extra: Partial<QuizRequestParams> = {}): QuizRequestParams => ({
  subject: 'Economía',
  subjectUnits: [{ name: 'Unidad 1', caracter: 'conceptual', topics: TEMAS } as never],
  topics: TEMAS,
  mode: 'practico',
  previousQuestions: [],
  questionCount: 4,
  nivel: 'Secundario',
  carrera: '',
  difficulty: 'intermedio',
  explicitQuestionTypes: ['multiple_choice'],
  ...extra,
})

interface Salida {
  indice: number
  sinVerificar?: boolean
  pregunta: { question: string }
}
const recolector = () => {
  const preguntas: Salida[] = []
  return { preguntas, enVivo: { alPregunta: (p: Salida) => void preguntas.push(p) } }
}

/** El texto del enunciado que ve el verificador, sacado del prompt. */
const enunciadoDe = (prompt: string) => prompt.match(/concepto (\w+)/)?.[1] ?? ''

beforeEach(() => {
  generateObject.mockReset()
  generateText.mockReset()
  modeloPara.mockReset()
  modeloPara.mockReturnValue({ modelo: 'modelo-simulado' })
  generateText.mockRejectedValue(new Error('sin respaldo de texto'))
  contador = 0
  for (const m of ['log', 'warn', 'error'] as const) vi.spyOn(console, m).mockImplementation(() => {})
  generateObject.mockImplementation(async (args: { schemaDescription: string }) => {
    const cantidad = Number(args.schemaDescription.match(/exactamente (\d+) preguntas/)?.[1] ?? 1)
    return { object: { questions: Array.from({ length: cantidad }, () => pregunta()) }, usage: undefined }
  })
})

/** Un verificador que dice «mal» para los conceptos en `malos` (a ciegas elige otra opción). */
const verificadorQue = (malos: (concepto: string, veces: number) => boolean): { llamar: Llamar; veces: Map<string, number> } => {
  const veces = new Map<string, number>()
  const llamar: Llamar = async ({ tarea, prompt }) => {
    const c = enunciadoDe(prompt)
    if (tarea === 'resolver') veces.set(c, (veces.get(c) ?? 0) + 1)
    const mal = malos(c, veces.get(c) ?? 1)
    return tarea === 'resolver' ? { objeto: { respuesta: mal ? 'A' : 'B', justificacion: 'x' } } : { objeto: { sostiene: true, motivo: 'x' } }
  }
  return { llamar, veces }
}

describe('generateQuiz en vivo con verificador de claves', () => {
  it('todas verifican bien: salen todas, sin marca, y no se rehace ninguna', async () => {
    const r = recolector()
    const { llamar } = verificadorQue(() => false)
    const res = await generateQuiz(params(), undefined, undefined, { enVivo: r.enVivo, verificador: { llamar } })
    expect(res.ok && res.faltan).toBe(0)
    expect(r.preguntas).toHaveLength(4)
    expect(r.preguntas.some((p) => p.sinVerificar)).toBe(false)
    expect(generateObject).toHaveBeenCalledTimes(1) // un solo lote de 4, ninguna rehecha
  })

  it('discrepa una vez: se rehace esa pregunta y la nueva sale', async () => {
    const r = recolector()
    const veredictos: { estado: string; rehecha: boolean; causa?: string | null }[] = []
    const { llamar } = verificadorQue((c) => c === 'alfaalfa') // sólo la primera generada
    const res = await generateQuiz(params(), undefined, undefined, { enVivo: r.enVivo, verificador: { llamar, alVeredicto: (v) => veredictos.push(v) } })
    expect(res.ok && res.faltan).toBe(0)
    expect(r.preguntas).toHaveLength(4)
    expect(r.preguntas.map((p) => p.pregunta.question)).not.toContain('Describí el concepto alfaalfa')
    expect(veredictos.filter((v) => v.rehecha)).toHaveLength(1)
    expect(veredictos.filter((v) => v.rehecha)[0].estado).toBe('ok')
    // CB0: el veredicto lleva la causa (la dudosa marcó «mal» por una de las dos llamadas; las buenas, null).
    expect(veredictos.filter((v) => v.estado === 'mal').every((v) => v.causa === 'ciego' || v.causa === 'coherencia')).toBe(true)
    expect(veredictos.filter((v) => v.estado === 'ok').every((v) => v.causa === null)).toBe(true)
    // Un pedido más, de una sola pregunta del mismo tipo.
    const pedidos = generateObject.mock.calls.map(([a]) => String(a.schemaDescription))
    expect(pedidos.some((d) => /exactamente 1 preguntas.*\(multiple_choice\)/.test(d))).toBe(true)
  })

  it('discrepa dos veces: se descarta con «clave_dudosa» y la reposición pide otra', async () => {
    const r = recolector()
    const descartes: MotivoDeDescarte[] = []
    // La primera generada y su rehecha (la cuarta) son malas; después todo bien.
    const { llamar } = verificadorQue((c) => c === 'alfaalfa' || c === 'deltaalfa')
    const res = await generateQuiz(
      params({ questionCount: 3 }),
      undefined,
      { descarte: (_, m) => void descartes.push(m) },
      { enVivo: r.enVivo, verificador: { llamar } },
    )
    expect(descartes).toContain('clave_dudosa')
    expect(res.ok && res.faltan).toBe(0)
    expect(r.preguntas).toHaveLength(3)
    const textos = r.preguntas.map((p) => p.pregunta.question)
    expect(textos).not.toContain('Describí el concepto alfaalfa')
  })

  it('una rehecha que no responde vence a su plazo: se descarta como clave_dudosa y la reposición sigue', async () => {
    const r = recolector()
    const descartes: MotivoDeDescarte[] = []
    const { llamar } = verificadorQue((c) => c === 'alfaalfa')
    let colgada = false
    const normal = generateObject.getMockImplementation()!
    generateObject.mockImplementation((args: { schemaDescription: string }) => {
      // El pedido de UNA pregunta (la rehecha) nunca contesta, pero respeta el abort.
      if (/exactamente 1 preguntas/.test(args.schemaDescription) && !colgada) {
        colgada = true
        return new Promise(() => {})
      }
      return normal(args)
    })
    const res = await generateQuiz(
      params({ questionCount: 3 }),
      undefined,
      { descarte: (_, m) => void descartes.push(m) },
      { enVivo: r.enVivo, verificador: { llamar, plazoDeRehechaMs: 40 } },
    )
    expect(descartes).toContain('clave_dudosa')
    expect(res.ok).toBe(true)
    expect(r.preguntas.map((p) => p.pregunta.question)).not.toContain('Describí el concepto alfaalfa')
  })

  it('el verificador vence: la pregunta sale igual con sinVerificar', async () => {
    const r = recolector()
    const llamar: Llamar = async () => {
      throw new Error('timeout')
    }
    const res = await generateQuiz(params(), undefined, undefined, { enVivo: r.enVivo, verificador: { llamar } })
    expect(res.ok && res.faltan).toBe(0)
    expect(r.preguntas).toHaveLength(4)
    expect(r.preguntas.every((p) => p.sinVerificar === true)).toBe(true)
  })

  it('un tipo que no se verifica pasa sin marca y sin llamar al verificador', async () => {
    const r = recolector()
    generateObject.mockImplementation(async () => ({
      object: {
        questions: [
          { id: 'o1', topic: 't1', topicName: 'Oferta y demanda', type: 'ordering', question: 'Ordená los pasos del ciclo.', items: ['Primero', 'Segundo', 'Tercero'], explanation: 'Así.' },
          { id: 'o2', topic: 't1', topicName: 'Oferta y demanda', type: 'ordering', question: 'Ordená las etapas del mercado.', items: ['Una', 'Dos', 'Tres'], explanation: 'Así.' },
        ],
      },
      usage: undefined,
    }))
    const llamar = vi.fn()
    await generateQuiz(params({ questionCount: 2, explicitQuestionTypes: ['ordering'] }), undefined, undefined, { enVivo: r.enVivo, verificador: { llamar } })
    expect(llamar).not.toHaveBeenCalled()
    expect(r.preguntas.length).toBeGreaterThan(0)
    expect(r.preguntas.some((p) => p.sinVerificar)).toBe(false)
  })

  it('sin `verificador` no se llama a nadie más (la válvula)', async () => {
    const r = recolector()
    await generateQuiz(params(), undefined, undefined, { enVivo: r.enVivo })
    expect(r.preguntas).toHaveLength(4)
    expect(r.preguntas.some((p) => p.sinVerificar)).toBe(false)
  })

  it('cada pregunta se verifica en paralelo: no se serializa', async () => {
    const r = recolector()
    let enVuelo = 0
    let maximo = 0
    const llamar: Llamar = async ({ tarea }) => {
      enVuelo++
      maximo = Math.max(maximo, enVuelo)
      await new Promise((ok) => setTimeout(ok, 15))
      enVuelo--
      return tarea === 'resolver' ? { objeto: { respuesta: 'B', justificacion: 'x' } } : { objeto: { sostiene: true, motivo: 'x' } }
    }
    await generateQuiz(params({ questionCount: 4 }), undefined, undefined, { enVivo: r.enVivo, verificador: { llamar } })
    expect(maximo).toBeGreaterThan(2)
  })
})

describe('BE1 · soloVerificadas (la práctica del alumno)', () => {
  it('el verificador no responde a tiempo con todas: salen igual (antes que una práctica vacía) y sin marca', async () => {
    const r = recolector()
    const llamar: Llamar = () => new Promise(() => {}) // nunca contesta
    const res = await generateQuiz(params(), undefined, undefined, { enVivo: r.enVivo, verificador: { llamar, timeoutMs: 20, soloVerificadas: true } })
    expect(res.ok).toBe(true)
    expect(r.preguntas.length).toBeGreaterThan(0)
    expect(r.preguntas.some((p) => p.sinVerificar)).toBe(false)
  })

  it('el verificador falla con todas: tampoco queda vacía ni marcada', async () => {
    const r = recolector()
    const llamar: Llamar = async () => {
      throw new Error('falla')
    }
    const res = await generateQuiz(params(), undefined, undefined, { enVivo: r.enVivo, verificador: { llamar, soloVerificadas: true } })
    expect(res.ok).toBe(true)
    expect(r.preguntas.length).toBeGreaterThan(0)
    expect(r.preguntas.some((p) => p.sinVerificar)).toBe(false)
  })

  it('falla sólo con una: esa no sale, la reposición pide otra y las cuatro que salen están verificadas', async () => {
    const r = recolector()
    const ok: Llamar = async ({ tarea }) => (tarea === 'resolver' ? { objeto: { respuesta: 'B', justificacion: 'x' } } : { objeto: { sostiene: true, motivo: 'x' } })
    const llamar: Llamar = async (pedido) => {
      if (enunciadoDe(pedido.prompt) === 'alfaalfa') throw new Error('falla')
      return ok(pedido)
    }
    const res = await generateQuiz(params(), undefined, undefined, { enVivo: r.enVivo, verificador: { llamar, soloVerificadas: true } })
    expect(res.ok && res.faltan).toBe(0)
    expect(r.preguntas).toHaveLength(4)
    expect(r.preguntas.map((p) => p.pregunta.question)).not.toContain('Describí el concepto alfaalfa')
    expect(r.preguntas.some((p) => p.sinVerificar)).toBe(false)
  })

  it('con una verificada y el resto sin responder: sale menos, no se rellena con las dudosas', async () => {
    const r = recolector()
    const llamar: Llamar = async ({ tarea, prompt }) => {
      if (enunciadoDe(prompt) !== 'alfaalfa' && enunciadoDe(prompt) !== '') throw new Error('falla')
      return tarea === 'resolver' ? { objeto: { respuesta: 'B', justificacion: 'x' } } : { objeto: { sostiene: true, motivo: 'x' } }
    }
    await generateQuiz(params(), undefined, undefined, { enVivo: r.enVivo, verificador: { llamar, soloVerificadas: true } })
    expect(r.preguntas.map((p) => p.pregunta.question)).toEqual(['Describí el concepto alfaalfa'])
  })
})

describe('BE1 · plazo global y corte del cliente (alumno)', () => {
  const okLlamar: Llamar = async ({ tarea }) => (tarea === 'resolver' ? { objeto: { respuesta: 'B', justificacion: 'x' } } : { objeto: { sostiene: true, motivo: 'x' } })
  const sinLaPrimera: Llamar = async (pedido) => {
    if (enunciadoDe(pedido.prompt) === 'alfaalfa') throw new Error('falla')
    return okLlamar(pedido)
  }

  it('pasado el plazo global no se piden reposiciones: se entrega lo verificado (menos preguntas)', async () => {
    const r = recolector()
    const res = await generateQuiz(params(), undefined, undefined, { enVivo: r.enVivo, verificador: { llamar: sinLaPrimera, soloVerificadas: true, plazoGlobalMs: -1 } })
    expect(res.ok).toBe(true)
    expect(r.preguntas).toHaveLength(3)
    expect(generateObject).toHaveBeenCalledTimes(1)
    expect(r.preguntas.some((p) => p.sinVerificar)).toBe(false)
  })

  it('con plazo global vencido y todo sin verificar: entrega las retenidas, sin marca', async () => {
    const r = recolector()
    const llamar: Llamar = () => new Promise(() => {})
    await generateQuiz(params(), undefined, undefined, { enVivo: r.enVivo, verificador: { llamar, timeoutMs: 20, soloVerificadas: true, plazoGlobalMs: -1 } })
    expect(r.preguntas.length).toBeGreaterThan(0)
    expect(r.preguntas.some((p) => p.sinVerificar)).toBe(false)
  })

  it('una clave «mal» con el plazo vencido no se rehace: se descarta', async () => {
    const r = recolector()
    const mala: Llamar = async (pedido) => {
      if (enunciadoDe(pedido.prompt) === 'alfaalfa') return pedido.tarea === 'resolver' ? { objeto: { respuesta: 'A', justificacion: 'x' } } : { objeto: { sostiene: true, motivo: 'x' } }
      return okLlamar(pedido)
    }
    await generateQuiz(params(), undefined, undefined, { enVivo: r.enVivo, verificador: { llamar: mala, soloVerificadas: true, plazoGlobalMs: -1 } })
    expect(generateObject).toHaveBeenCalledTimes(1) // ni rehecha ni reposición
    expect(r.preguntas).toHaveLength(3)
  })

  it('si el cliente corta durante la verificación no se piden más lotes ni reposiciones', async () => {
    const r = recolector()
    const corte = new AbortController()
    const llamar: Llamar = async (pedido) => {
      corte.abort()
      return sinLaPrimera(pedido)
    }
    await generateQuiz(params(), undefined, undefined, { enVivo: r.enVivo, signal: corte.signal, verificador: { llamar, soloVerificadas: true } })
    expect(generateObject).toHaveBeenCalledTimes(1)
  })
})
