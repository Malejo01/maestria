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
import { motivoDeNoAptaParaElBanco } from './programas-compartidos-banco'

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

describe('L13.3-b · descartar antes de pagar el verificador y contar lo que se tira', () => {
  const matematica = (extra: Partial<QuizRequestParams> = {}) =>
    params({ subject: 'Matemática', subjectUnits: [{ name: 'Unidad 1', topics: TEMAS } as never], questionCount: 1, ...extra })
  const mc = (question: string, options: string[], correctAnswer: number) => ({ id: question, topic: 't1', topicName: 'Oferta y demanda', type: 'multiple_choice', question, options, correctAnswer, explanation: 'Porque sí.' })
  const SESGADA = mc('¿Cuál de estas opciones describe un número primo?', ['3', '4', '5', 'El número cinco, que es el único primo entre los dados'], 3)
  const BUENA = mc('¿Qué opción nombra a la segunda letra griega?', ['Alfa', 'Beta', 'Gama', 'Rota'], 1)

  /** La primera tanda trae `primera`; las que siguen, `despues`. */
  const tandas = (primera: unknown[], despues: unknown[] = [BUENA]) => {
    let n = 0
    generateObject.mockImplementation(async () => ({ object: { questions: structuredClone(n++ === 0 ? primera : despues) }, usage: undefined }))
  }
  /** Dice «ok» a todo (elige la letra de la clave) y anota qué enunciados le pidieron mirar. */
  const contador_ = (...preguntas: ReturnType<typeof mc>[]) => {
    const vistos: string[] = []
    const llamar: Llamar = async ({ tarea, prompt }) => {
      const q = preguntas.find((p) => prompt.includes(p.question))
      vistos.push(q?.question ?? '?')
      return tarea === 'resolver' ? { objeto: { respuesta: 'ABCD'[q?.correctAnswer ?? 1], justificacion: 'x' } } : { objeto: { sostiene: true, motivo: 'x' } }
    }
    return { llamar, vistos }
  }
  const correr = async (p: QuizRequestParams, llamar: Llamar, extra: Record<string, unknown> = {}, observado = true) => {
    const r = recolector()
    const descartes: MotivoDeDescarte[] = []
    const res = await generateQuiz(p, undefined, observado ? { descarte: (_, m) => void descartes.push(m) } : undefined, { enVivo: r.enVivo, verificador: { llamar, soloVerificadas: true }, ...extra })
    return { res, descartes, salieron: r.preguntas.map((x) => x.pregunta.question) }
  }
  const noApta = (q: Record<string, unknown>) => motivoDeNoAptaParaElBanco(q)
  /** La llamada del banco, sin que descarte nada por sus reglas. */
  const banco = { descartarAntesDeVerificar: () => null }

  it('con `descartarAntesDeVerificar`, la no apta no se verifica y se repone', async () => {
    tandas([SESGADA])
    const { llamar, vistos } = contador_(SESGADA, BUENA)
    const r = await correr(matematica(), llamar, { descartarAntesDeVerificar: noApta })
    expect(vistos.filter((v) => v === SESGADA.question)).toHaveLength(0)
    expect(r.descartes).toEqual(['no-apta:clave'])
    expect(r.salieron).toEqual([BUENA.question])
  })

  it('sin la opción (la docente) se verifica y sale igual que hoy', async () => {
    tandas([SESGADA])
    const { llamar, vistos } = contador_(SESGADA)
    const r = await correr(matematica(), llamar)
    expect(vistos).toEqual([SESGADA.question, SESGADA.question])
    expect(r.salieron).toEqual([SESGADA.question])
    expect(r.descartes).toEqual([])
  })

  const PREVIA = { question: 'Calculá 7 · 8.' }
  const REVESTIDA = mc('Si multiplicás 8 por 7, ¿qué obtenés?', ['54', '56', '63', '48'], 1)

  it('con `firmasDeLasPrevias`, la parecida a una previa no se verifica', async () => {
    tandas([REVESTIDA])
    const { llamar, vistos } = contador_(REVESTIDA, BUENA)
    const r = await correr(matematica({ previousQuestions: [PREVIA] }), llamar, { firmasDeLasPrevias: true })
    expect(vistos.filter((v) => v === REVESTIDA.question)).toHaveLength(0)
    expect(r.descartes).toEqual(['parecida-a-previa'])
    expect(r.salieron).toEqual([BUENA.question])
  })

  it('sin la opción, la parecida a una previa se verifica y sale', async () => {
    tandas([REVESTIDA])
    const { llamar, vistos } = contador_(REVESTIDA)
    const r = await correr(matematica({ previousQuestions: [PREVIA] }), llamar)
    expect(vistos).toHaveLength(2)
    expect(r.salieron).toEqual([REVESTIDA.question])
  })

  it('se piden 3 y la tanda trae 4: salen 3 y hay 1 «sobrante»', async () => {
    const cuatro = [pregunta(), pregunta(), pregunta(), pregunta()]
    tandas(cuatro)
    const { llamar } = verificadorQue(() => false)
    const r = await correr(params({ questionCount: 3 }), llamar, banco)
    expect(r.salieron).toHaveLength(3)
    expect(r.descartes).toEqual(['sobrante'])
  })

  it('lo que queda de reserva por el tope de un tipo y no entra también es «sobrante»', async () => {
    const orden = (question: string, items: string[]) => ({ id: question, topic: 't1', topicName: 'Oferta y demanda', type: 'ordering', question, items, explanation: 'Así.' })
    tandas([pregunta(), pregunta(), pregunta(), orden('Ordená los pasos del ciclo.', ['Primero', 'Segundo', 'Tercero']), orden('Ordená las etapas del mercado.', ['Apertura', 'Negociación', 'Cierre'])], [])
    const { llamar } = verificadorQue(() => false)
    const r = await correr(params({ questionCount: 4, explicitQuestionTypes: ['multiple_choice', 'ordering'] }), llamar, banco)
    expect(r.salieron).toHaveLength(4)
    expect(r.descartes).toEqual(['sobrante'])
  })

  /** Responde «ok» a todo menos a la primera generada, que hace `falla`. */
  const conUnaQue = (falla: () => Promise<never>): Llamar => async ({ tarea, prompt }) => {
    if (enunciadoDe(prompt) === 'alfaalfa') return falla()
    return tarea === 'resolver' ? { objeto: { respuesta: 'B', justificacion: 'x' } } : { objeto: { sostiene: true, motivo: 'x' } }
  }
  const colgada = () => new Promise<never>(() => {})
  const rota = () => Promise.reject(new Error('el modelo falló'))
  const conPlazoCorto = (llamar: Llamar) => ({ ...banco, verificador: { llamar, soloVerificadas: true, timeoutMs: 20 } })

  it('una verificación que no llega a tiempo y no se entrega es «vencida»', async () => {
    const llamar = conUnaQue(colgada)
    const r = await correr(params(), llamar, conPlazoCorto(llamar))
    expect(r.salieron).toHaveLength(4)
    expect(r.descartes).toEqual(['vencida'])
  })

  it('un error del modelo no es «vencida»: es «sin-veredicto»', async () => {
    const r = await correr(params(), conUnaQue(rota), banco)
    expect(r.salieron).toHaveLength(4)
    expect(r.descartes).toEqual(['sin-veredicto'])
  })

  it('con la opción del banco, la original «mal» que se rehace con éxito se cuenta', async () => {
    const { llamar } = verificadorQue((c) => c === 'alfaalfa')
    const r = await correr(params(), llamar, banco)
    expect(r.salieron).toHaveLength(4)
    expect(r.descartes).toEqual(['clave_dudosa'])
  })

  it('sin la opción del banco, el observador recibe los mismos motivos que antes: ni sobrante, ni vencida, ni la rehecha', async () => {
    const casos: [QuizRequestParams, Llamar][] = [
      [params({ questionCount: 3 }), verificadorQue(() => false).llamar],
      [params(), conUnaQue(rota)],
      [params(), verificadorQue((c) => c === 'alfaalfa').llamar],
    ]
    for (const [p, llamar] of casos) {
      contador = 0
      tandas([pregunta(), pregunta(), pregunta(), pregunta()], [pregunta()])
      const r = await correr(p, llamar)
      expect(r.descartes).toEqual([])
    }
  })

  it('con la opción del banco, lo descartado antes de verificar va en la lista de «no repitas» del pedido siguiente', async () => {
    tandas([SESGADA])
    const { llamar } = contador_(SESGADA, BUENA)
    await correr(matematica(), llamar, { descartarAntesDeVerificar: noApta })
    expect(JSON.stringify(generateObject.mock.calls[1][0])).toContain(SESGADA.question)
  })

  it('las retenidas que sí se entregan (no salió ninguna otra) no son «vencida»', async () => {
    const llamar: Llamar = async () => {
      throw new Error('timeout')
    }
    const r = await correr(params(), llamar, banco)
    expect(r.salieron).toHaveLength(4)
    expect(r.descartes.filter((m) => m === 'sin-veredicto')).toHaveLength(r.descartes.length)
    // Lo generado = lo que salió + lo descartado.
    const generadas = generateObject.mock.calls.length
    expect(generadas).toBeGreaterThan(0)
    expect(r.salieron.length + r.descartes.length).toBe(contador)
  })

  it('lo emitido es idéntico con y sin observador', async () => {
    const emitir_ = async (observado: boolean) => {
      contador = 0
      vi.spyOn(Math, 'random').mockReturnValue(0.3)
      tandas([SESGADA, REVESTIDA, BUENA])
      const { llamar } = contador_(SESGADA, REVESTIDA, BUENA)
      return (await correr(matematica({ previousQuestions: [PREVIA], questionCount: 2 }), llamar, { descartarAntesDeVerificar: noApta, firmasDeLasPrevias: true }, observado)).salieron
    }
    const con = await emitir_(true)
    const sin = await emitir_(false)
    expect(con).toEqual(sin)
    expect(con).toContain(BUENA.question)
  })
})

describe('L31-b · prompt de cortas y verdadero/falso, y la opción del banco', () => {
  const corta = () => ({ id: 'c1', topic: 't1', topicName: 'Oferta y demanda', type: 'short_answer', question: '¿Cómo se llama el punto donde se cruzan las curvas?', acceptedAnswers: ['equilibrio'], explanation: 'Porque sí.' })

  beforeEach(() => {
    generateObject.mockImplementation(async () => ({ object: { questions: [corta()] }, usage: undefined }))
  })

  const pedido = (extra: Partial<QuizRequestParams>) => params({ questionCount: 1, ...extra })

  it('el prompt pide de 1 a 6 aceptadas, una sola respuesta posible y las tres reglas de verdadero/falso', async () => {
    await generateQuiz(pedido({ explicitQuestionTypes: ['short_answer', 'true_false'] }), () => {}, undefined, { enVivo: recolector().enVivo })
    const texto = JSON.stringify(generateObject.mock.calls[0][0])
    expect(texto).toContain('de 1 a 6 strings')
    expect(texto).toMatch(/admite UNA sola respuesta correcta/)
    expect(texto).toMatch(/nombrá un ejemplo/i)
    expect(texto).toMatch(/UNA sola afirmación/)
    expect(texto).toMatch(/doble negación/i)
    // L31-d: los ejemplos son los que marca el validador; «no … nunca» es castellano normal.
    expect(texto).toContain('no es falso que…')
    expect(texto).toContain('no deja de ser…')
    expect(texto).not.toContain('no… nunca')
    expect(texto).toMatch(/la explicación/i)
  })

  it('las cortas se revisan solo con `paraElBanco`', async () => {
    const llamar = vi.fn<Llamar>(async () => ({ objeto: { admite_varias: false, ambigua: false, falta_informacion: false, faltan_aceptadas: ['punto de equilibrio'], otra_respuesta: '', motivo: '' } }))
    const sin = recolector()
    await generateQuiz(pedido({ explicitQuestionTypes: ['short_answer'] }), () => {}, undefined, { enVivo: sin.enVivo, verificador: { llamar } })
    expect(llamar).not.toHaveBeenCalled()

    const veredictos: { estado: string; aceptadas?: string[] }[] = []
    await generateQuiz(pedido({ explicitQuestionTypes: ['short_answer'] }), () => {}, undefined, {
      enVivo: recolector().enVivo,
      verificador: { llamar, paraElBanco: true, alVeredicto: (v) => void veredictos.push(v) },
    })
    expect(llamar).toHaveBeenCalled()
    expect(veredictos[0]).toMatchObject({ estado: 'ok', aceptadas: ['equilibrio', 'punto de equilibrio'] })
  })
})
