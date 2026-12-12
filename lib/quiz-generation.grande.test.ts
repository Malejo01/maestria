import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS409 — un cuestionario grande (un diagnóstico integral de 27 preguntas) no entra en UNA llamada de 8000 tokens:
 * se reparte en llamadas parejas, cada una con su reintento, y lo que gasta una llamada que falla también se anota.
 * Modelo simulado: ninguna llamada real a la IA.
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
vi.mock('@/lib/modelos-ia', () => ({ modeloPara }))

import { usoDelError } from './ai-usage'
import { ErrorTopeDeSalida, generateQuiz, repartirEnLlamadas, TOPE_POR_LLAMADA, type QuizRequestParams } from './quiz-generation'
import type { QuestionType } from './types'

const TEMAS = [
  { id: 't1', name: 'Oferta y demanda' },
  { id: 't2', name: 'Elasticidad' },
  { id: 't3', name: 'Costos de producción' },
]

/** Una palabra distinta por pregunta, sin números: así la dedup no confunde dos enunciados. */
const palabra = (n: number) => {
  let s = ''
  let k = n + 1
  while (k > 0) {
    s = String.fromCharCode(97 + ((k - 1) % 26)) + s
    k = Math.floor((k - 1) / 26)
  }
  return `${s}${s}${s}`.replace(/(.)\1\1\1/g, '$1$1')
}
let contador = 0
function pregunta(tipo: QuestionType): Record<string, unknown> {
  contador++
  const w = palabra(contador * 7)
  const base = { id: `x${contador}`, topic: 't1', topicName: 'Oferta y demanda', explanation: 'Porque sí.' }
  if (tipo === 'true_false') return { ...base, type: tipo, question: `El concepto ${w} se define por su contrario.`, correctAnswer: true }
  return { ...base, type: 'multiple_choice', question: `Describí el concepto ${w} del mercado`, options: [`Uno ${w}`, `Dos ${w}`, `Tres ${w}`, `Cuatro ${w}`], correctAnswer: 1 }
}

const lectura = (args: { schemaDescription: string }) => {
  const m = args.schemaDescription.match(/exactamente (\d+) preguntas.*\(([^)]*)\)\.$/)
  return { cantidad: Number(m?.[1] ?? 0), tipos: (m?.[2] ?? '').split(', ') as QuestionType[] }
}

const params = (extra: Partial<QuizRequestParams> = {}): QuizRequestParams => ({
  subject: 'Economía',
  subjectUnits: [{ name: 'Unidad 1', caracter: 'conceptual', topics: TEMAS } as never],
  topics: TEMAS,
  mode: 'practico',
  previousQuestions: [],
  questionCount: 27,
  nivel: 'Secundario',
  carrera: '',
  difficulty: 'intermedio',
  explicitQuestionTypes: ['multiple_choice'],
  ...extra,
})

/** Responde como un modelo: la cantidad pedida, de los tipos que le dejan (por defecto sólo opción múltiple). */
const responde = (soloTipos?: (tipos: QuestionType[]) => QuestionType[]) => async (args: { schemaDescription: string }) => {
  const { cantidad, tipos } = lectura(args)
  const usar = soloTipos ? soloTipos(tipos) : tipos
  return { object: { questions: Array.from({ length: cantidad }, (_, i) => pregunta(usar[i % usar.length])) }, usage: { inputTokens: 100, outputTokens: 50 } }
}

beforeEach(() => {
  generateObject.mockReset()
  generateText.mockReset()
  modeloPara.mockReset()
  modeloPara.mockReturnValue({ modelo: 'modelo-simulado' })
  generateText.mockRejectedValue(new Error('sin respaldo de texto'))
  contador = 0
  for (const m of ['log', 'warn', 'error'] as const) vi.spyOn(console, m).mockImplementation(() => {})
})

describe('repartirEnLlamadas', () => {
  it('lo que entra en una llamada no se parte', () => {
    expect(repartirEnLlamadas(1)).toEqual([1])
    expect(repartirEnLlamadas(10)).toEqual([10])
    expect(repartirEnLlamadas(TOPE_POR_LLAMADA)).toEqual([TOPE_POR_LLAMADA])
  })
  it('27 salen en 9 + 9 + 9; 13 en 7 + 6; 40 en 4 llamadas parejas', () => {
    expect(repartirEnLlamadas(27)).toEqual([9, 9, 9])
    expect(repartirEnLlamadas(13)).toEqual([7, 6])
    expect(repartirEnLlamadas(40)).toEqual([10, 10, 10, 10])
  })
  it('ninguna llamada pasa del tope y la suma es el total, para cualquier cantidad', () => {
    for (let n = 1; n <= 80; n++) {
      const partes = repartirEnLlamadas(n)
      expect(partes.reduce((a, b) => a + b, 0)).toBe(n)
      expect(Math.max(...partes)).toBeLessThanOrEqual(TOPE_POR_LLAMADA)
      expect(Math.max(...partes) - Math.min(...partes)).toBeLessThanOrEqual(1)
    }
  })
})

describe('usoDelError', () => {
  it('toma el uso que el SDK adjunta al error', () => {
    expect(usoDelError({ usage: { inputTokens: 10, outputTokens: 8000, totalTokens: 8010 } })).toEqual({ inputTokens: 10, outputTokens: 8000, totalTokens: 8010 })
  })
  it('sin uso (red, 429, error común) no devuelve nada', () => {
    expect(usoDelError(new Error('red'))).toBeUndefined()
    expect(usoDelError(null)).toBeUndefined()
    expect(usoDelError({ usage: {} })).toBeUndefined()
    expect(usoDelError({ usage: 'x' })).toBeUndefined()
  })
})

describe('generateQuiz con un pedido grande', () => {
  it('27 preguntas se arman en tres llamadas de 9 y salen las 27', async () => {
    generateObject.mockImplementation(responde())
    const res = await generateQuiz(params())
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.questions).toHaveLength(27)
    expect(generateObject.mock.calls.map(([a]) => lectura(a).cantidad).sort()).toEqual([9, 9, 9])
    expect(new Set(res.questions.map((q) => q.question)).size).toBe(27)
  })

  it('un pedido de 10 sigue siendo UNA llamada', async () => {
    generateObject.mockImplementation(responde())
    const res = await generateQuiz(params({ questionCount: 10 }))
    expect(res.ok).toBe(true)
    expect(generateObject).toHaveBeenCalledTimes(1)
  })

  it('cada llamada sabe que es una parte y no cambia el tope ni el modelo', async () => {
    generateObject.mockImplementation(responde())
    await generateQuiz(params())
    const prompts = generateObject.mock.calls.map(([a]) => String(a.prompt))
    expect(prompts.some((p) => p.includes('parte 1 de 3'))).toBe(true)
    expect(prompts.some((p) => p.includes('parte 3 de 3'))).toBe(true)
    for (const [a] of generateObject.mock.calls) expect(a.maxOutputTokens).toBe(8000)
  })

  it('una llamada que corta por length se reintenta SOLA (más corta) y las otras no se repiten', async () => {
    let corto = false
    generateObject.mockImplementation(async (args: { schemaDescription: string }) => {
      if (!corto) {
        corto = true
        throw Object.assign(new Error('No object generated'), { usage: { inputTokens: 100, outputTokens: 8000 } })
      }
      return responde()(args)
    })
    generateText.mockResolvedValueOnce({ text: '', finishReason: 'length', usage: { inputTokens: 100, outputTokens: 8000 } })
    const usos: unknown[] = []
    const res = await generateQuiz(params(), (u) => usos.push(u))
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.questions).toHaveLength(27)
    const cantidades = generateObject.mock.calls.map(([a]) => lectura(a).cantidad).sort((a, b) => a - b)
    // Dos llamadas de 9 intactas, la que cortó (1 intento) y sus dos mitades de 5 y 4.
    expect(cantidades).toEqual([4, 5, 9, 9, 9])
    // El gasto de la que cortó quedó anotado (la de objeto y la de texto), además de las que salieron bien.
    expect(usos.filter((u) => (u as { outputTokens?: number })?.outputTokens === 8000)).toHaveLength(2)
  })

  it('una llamada que falla una vez se repite sola y el pedido sale completo', async () => {
    generateObject.mockImplementation(async (args: { schemaDescription: string }) => {
      if (lectura(args).cantidad === 9 && generateObject.mock.calls.length === 1) throw new Error('JSON roto')
      return responde()(args)
    })
    // Falla la primera de 9 y, en el reintento (otra llamada de 9), anda: el pedido sale completo.
    const res = await generateQuiz(params())
    expect(res.ok).toBe(true)
  })

  it('los tipos pedidos a mano se garantizan aunque el pedido se haya partido', async () => {
    // Las llamadas grandes sólo devuelven opción múltiple; la tanda de reposición, que pide sólo verdadero/falso, lo trae.
    generateObject.mockImplementation(responde((tipos) => (tipos.length === 1 ? tipos : ['multiple_choice'])))
    const res = await generateQuiz(params({ explicitQuestionTypes: ['multiple_choice', 'true_false'] }))
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.questions).toHaveLength(27)
    expect(res.questions.some((q) => q.type === 'true_false')).toBe(true)
    expect(res.questions.some((q) => q.type === 'multiple_choice')).toBe(true)
  })
})

describe('el uso de una generación que falla', () => {
  it('una llamada que corta por length anota lo que gastó antes de lanzar', async () => {
    generateObject.mockRejectedValue(Object.assign(new Error('No object generated'), { usage: { inputTokens: 120, outputTokens: 8000 } }))
    generateText.mockResolvedValue({ text: '', finishReason: 'length', usage: { inputTokens: 120, outputTokens: 8000 } })
    const usos: Array<{ inputTokens?: number; outputTokens?: number } | undefined> = []
    await expect(generateQuiz(params({ questionCount: 10 }), (u) => usos.push(u))).rejects.toBeInstanceOf(ErrorTopeDeSalida)
    // La de objeto (que lanzó) y la de texto (que volvió vacía): las dos gastaron 8000 de salida.
    expect(usos.map((u) => u?.outputTokens)).toEqual([8000, 8000])
  })

  it('un error sin uso (red) no inventa filas', async () => {
    generateObject.mockRejectedValue(new Error('fetch failed'))
    generateText.mockRejectedValue(new Error('fetch failed'))
    const usos: unknown[] = []
    await expect(generateQuiz(params({ questionCount: 10 }), (u) => usos.push(u))).rejects.toThrow()
    expect(usos).toEqual([])
  })
})

describe('LS409b · partes hermanas, plazo y corte con texto parcial', () => {
  const abortado = () => Object.assign(new Error('The operation was aborted'), { name: 'AbortError' })
  /** Una llamada que espera hasta que la abortan (o hasta que la sueltan). */
  const esperaElCorte = (args: { abortSignal?: AbortSignal }) =>
    new Promise<never>((_, rechazar) => {
      if (args.abortSignal?.aborted) return rechazar(abortado())
      args.abortSignal?.addEventListener('abort', () => rechazar(abortado()), { once: true })
    })

  it('si una parte falla de forma definitiva, las hermanas se abortan y se espera a que terminen todas antes de relanzar', async () => {
    let enVuelo = 0
    const vistas: boolean[] = []
    generateObject.mockImplementation(async (args: { prompt: string; abortSignal?: AbortSignal }) => {
      enVuelo++
      try {
        if (String(args.prompt).includes('parte 1 de 3')) throw new Error('No object generated: JSON roto')
        const señal = args.abortSignal
        await esperaElCorte({ abortSignal: señal }).catch((e) => {
          vistas.push(señal?.aborted === true)
          throw e
        })
        throw new Error('no debía llegar')
      } finally {
        enVuelo--
      }
    })
    await expect(generateQuiz(params())).rejects.toThrow(/sin respaldo de texto|JSON roto/)
    // Cuando la ruta recibe el error no queda ninguna llamada en vuelo (todo uso ya está anotado)...
    expect(enVuelo).toBe(0)
    // ...y las hermanas terminaron porque las abortaron, no porque salieran bien.
    expect(vistas).toEqual([true, true])
  })

  it('el error que sube es el de la parte que falló, no el AbortError de las abortadas', async () => {
    generateObject.mockImplementation(async (args: { prompt: string; abortSignal?: AbortSignal }) => {
      if (String(args.prompt).includes('parte 1 de 3')) throw new Error('No object generated: JSON roto')
      return esperaElCorte(args)
    })
    await expect(generateQuiz(params())).rejects.not.toMatchObject({ name: 'AbortError' })
  })

  it('con poco plazo no se abre un reintento', async () => {
    generateObject.mockImplementation(async (args: { schemaDescription: string; prompt: string }) => {
      if (String(args.prompt).includes('parte 1 de 3')) throw new Error('No object generated: JSON roto')
      return responde()(args)
    })
    await expect(generateQuiz(params(), undefined, undefined, { plazoMs: 10_000 })).rejects.toThrow()
    // Una llamada por parte: la que falló no se repitió.
    expect(generateObject).toHaveBeenCalledTimes(3)
  })

  it('con plazo de sobra la misma falla se reintenta y el pedido sale', async () => {
    let fallo = false
    generateObject.mockImplementation(async (args: { schemaDescription: string; prompt: string }) => {
      if (!fallo && String(args.prompt).includes('parte 1 de 3')) {
        fallo = true
        throw new Error('No object generated: JSON roto')
      }
      return responde()(args)
    })
    const res = await generateQuiz(params(), undefined, undefined, { plazoMs: 110_000 })
    expect(res.ok).toBe(true)
    expect(generateObject).toHaveBeenCalledTimes(4)
  })

  it('al vencer el plazo se corta lo que siga en vuelo', async () => {
    generateObject.mockImplementation(async (args: { abortSignal?: AbortSignal }) => esperaElCorte(args))
    const t0 = Date.now()
    await expect(generateQuiz(params(), undefined, undefined, { plazoMs: 60 })).rejects.toThrow()
    expect(Date.now() - t0).toBeLessThan(5_000)
  })

  it('sin `plazoMs` nada cambia: ninguna llamada lleva un corte propio', async () => {
    generateObject.mockImplementation(responde())
    await generateQuiz(params({ questionCount: 10 }))
    expect(generateObject.mock.calls[0][0].abortSignal).toBeUndefined()
  })

  it('un corte por length con texto parcial (finishReason del SDK) parte la parte en mitades y no gasta el texto de respaldo', async () => {
    let corto = false
    generateObject.mockImplementation(async (args: { schemaDescription: string }) => {
      if (!corto && lectura(args).cantidad === 9) {
        corto = true
        throw Object.assign(new Error('No object generated: could not parse the response.'), { finishReason: 'length', usage: { inputTokens: 100, outputTokens: 8000 } })
      }
      return responde()(args)
    })
    const usos: unknown[] = []
    const res = await generateQuiz(params(), (u) => usos.push(u))
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.questions).toHaveLength(27)
    expect(generateObject.mock.calls.map(([a]) => lectura(a).cantidad).sort((a, b) => a - b)).toEqual([4, 5, 9, 9, 9])
    expect(generateText).not.toHaveBeenCalled()
    expect(usos.filter((u) => (u as { outputTokens?: number })?.outputTokens === 8000)).toHaveLength(1)
  })
})
