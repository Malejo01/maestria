import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Tanda AM · AM1 — `generateQuiz` en paralelo y a la vista, con el modelo
 * simulado (ninguna llamada real a la IA).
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

import { generateQuiz, respaldoPorLote, type QuizRequestParams } from './quiz-generation'
import type { QuestionType } from './types'

const TEMAS = [
  { id: 't1', name: 'Oferta y demanda' },
  { id: 't2', name: 'Elasticidad' },
  { id: 't3', name: 'Costos de producción' },
]

const LETRAS = 'abcdefghijklmnopqrstuvwxyz'
let contador = 0

/** Una pregunta de cada tipo, con un texto sin números (para que la dedup sólo mire las palabras). */
function pregunta(tipo: QuestionType, marca: string, j: number): Record<string, unknown> {
  contador++
  const base = { id: `x${contador}`, topic: 't1', topicName: 'Oferta y demanda', explanation: 'Porque sí.' }
  const texto = `Describí el concepto ${marca}${LETRAS[j % 26]}${LETRAS[Math.floor(j / 26)]}`
  if (tipo === 'true_false') return { ...base, type: tipo, question: `El concepto ${marca}${LETRAS[j]} se define por su contrario.`, correctAnswer: true }
  if (tipo === 'ordering') return { ...base, type: tipo, question: `Ordená los pasos de ${marca}${LETRAS[j]}.`, items: ['Primero', 'Segundo', 'Tercero'] }
  return { ...base, type: 'multiple_choice', question: texto, options: [`Uno ${marca}${j}`, `Dos ${marca}${j}`, `Tres ${marca}${j}`, `Cuatro ${marca}${j}`], correctAnswer: 1 }
}

/** Los temas que ve el lote en «TEMAS SELECCIONADOS» (el currículum arriba lista todos). */
const temasDelLote = (prompt: unknown) => String(prompt).split('ÚNICO ALCANCE DEL CUESTIONARIO:\n')[1]?.split('\n\n')[0] ?? ''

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
  questionCount: 10,
  nivel: 'Secundario',
  carrera: '',
  difficulty: 'intermedio',
  explicitQuestionTypes: ['multiple_choice'],
  ...extra,
})

interface Salida {
  id: string
  indice: number
  pregunta: { type: string; question: string }
}
const recolector = () => {
  const preguntas: Salida[] = []
  const avisos: string[] = []
  return {
    preguntas,
    avisos,
    enVivo: { alPregunta: (p: Salida) => void preguntas.push(p), alAviso: (m: string) => void avisos.push(m) },
  }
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

describe('generateQuiz en vivo · lotes en paralelo', () => {
  it('10 preguntas salen en 3 lotes (4/3/3) pedidos a la vez, y cada lote ve sus temas', async () => {
    const pendientes: Array<(r: unknown) => void> = []
    generateObject.mockImplementation(
      (args: { schemaDescription: string }) =>
        new Promise((resolver) => {
          const { cantidad } = lectura(args)
          const lote = pendientes.length
          pendientes.push(() => resolver({ object: { questions: Array.from({ length: cantidad }, (_, j) => pregunta('multiple_choice', `L${LETRAS[lote]}`, j)) }, usage: undefined }))
        }),
    )
    const r = recolector()
    const corrida = generateQuiz(params(), undefined, undefined, { enVivo: r.enVivo })

    // Los tres lotes están en vuelo antes de que termine ninguno.
    await vi.waitFor(() => expect(generateObject).toHaveBeenCalledTimes(3))
    expect(generateObject.mock.calls.map(([a]) => lectura(a).cantidad)).toEqual([4, 3, 3])
    const temas = generateObject.mock.calls.map(([a]) => temasDelLote(a.prompt))
    expect(temas).toEqual(['- Oferta y demanda', '- Elasticidad', '- Costos de producción'])

    // El último lote llega primero: sus preguntas ocupan los lugares 7–9, no 0–2.
    pendientes[2](null)
    await vi.waitFor(() => expect(r.preguntas).toHaveLength(3))
    expect(r.preguntas.map((p) => p.indice)).toEqual([7, 8, 9])
    pendientes[0](null)
    pendientes[1](null)
    const res = await corrida

    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.faltan).toBe(0)
    expect(res.questions).toHaveLength(10)
    expect(r.preguntas.map((p) => p.indice).sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
    expect(new Set(r.preguntas.map((p) => p.id)).size).toBe(10)
    // El id interno de cada pregunta sigue al lugar.
    for (const p of r.preguntas) expect((p.pregunta as unknown as { id: string }).id).toBe(`q${p.indice + 1}`)
  })

  it('un lote que falla: los demás llegan, faltan > 0 y se avisa', async () => {
    generateObject.mockImplementation(async (args: { schemaDescription: string; prompt: string }) => {
      if (temasDelLote(args.prompt).includes('Elasticidad')) throw new Error('Claude caído')
      const { cantidad } = lectura(args)
      return { object: { questions: Array.from({ length: cantidad }, (_, j) => pregunta('multiple_choice', `M${LETRAS[contador % 26]}${LETRAS[Math.floor(contador / 26)]}`, j)) }, usage: undefined }
    })
    const r = recolector()
    const res = await generateQuiz(params(), undefined, undefined, { enVivo: r.enVivo })
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(r.preguntas).toHaveLength(7)
    expect(res.faltan).toBe(3)
    expect(r.avisos.join(' ')).toMatch(/no salió/)
    // Los lugares del lote caído quedan vacíos.
    expect(r.preguntas.map((p) => p.indice).sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 7, 8, 9])
  })

  it('si caen todos los lotes, lanza (la ruta lo vuelve un error)', async () => {
    generateObject.mockRejectedValue(new Error('todo caído'))
    generateText.mockRejectedValue(new Error('todo caído'))
    const r = recolector()
    await expect(generateQuiz(params(), undefined, undefined, { enVivo: r.enVivo })).rejects.toThrow('todo caído')
    expect(r.preguntas).toHaveLength(0)
  })
})

describe('generateQuiz en vivo · un lote caído y una ronda extra', () => {
  it('los lugares del lote que cayó se liberan: la tanda extra los completa sin huecos ni NaN', async () => {
    let llamada = 0
    generateObject.mockImplementation(async (args: { schemaDescription: string }) => {
      const mia = llamada++
      if (mia === 1) throw new Error('Claude caído una vez')
      const { cantidad } = lectura(args)
      return { object: { questions: Array.from({ length: cantidad }, (_, j) => pregunta('multiple_choice', `E${LETRAS[mia]}`, j)) }, usage: undefined }
    })
    const r = recolector()
    const res = await generateQuiz(params(), undefined, undefined, { enVivo: r.enVivo })
    expect(res.ok && res.faltan).toBe(0)
    const indices = r.preguntas.map((p) => p.indice).sort((a, b) => a - b)
    expect(indices).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
    expect(indices.every(Number.isInteger)).toBe(true)
    expect(res.ok && res.questions).toHaveLength(10)
  })
})

describe('generateQuiz en vivo · el cliente se fue', () => {
  it('con el pedido ya cortado no se llama al modelo', async () => {
    const control = new AbortController()
    control.abort()
    const r = recolector()
    const res = await generateQuiz(params(), undefined, undefined, { enVivo: r.enVivo, signal: control.signal })
    expect(generateObject).not.toHaveBeenCalled()
    expect(res.ok).toBe(false)
  })

  it('si se corta mientras un lote cae, no se piden tandas extra', async () => {
    const control = new AbortController()
    let llamada = 0
    generateObject.mockImplementation(async (args: { schemaDescription: string }) => {
      const mia = llamada++
      if (mia === 1) {
        control.abort()
        throw new Error('cortado')
      }
      const { cantidad } = lectura(args)
      return { object: { questions: Array.from({ length: cantidad }, (_, j) => pregunta('multiple_choice', `F${LETRAS[mia]}`, j)) }, usage: undefined }
    })
    const r = recolector()
    const res = await generateQuiz(params(), undefined, undefined, { enVivo: r.enVivo, signal: control.signal })
    // Ni la tercera del primer reparto ni ninguna tanda extra: nadie las espera.
    expect(generateObject.mock.calls.length).toBeLessThanOrEqual(3)
    expect(res.ok && res.faltan).toBeGreaterThan(0)
  })
})

describe('generateQuiz en vivo · dedup entre lotes', () => {
  it('la pregunta repetida entre lotes se descarta y una tanda extra completa con otra', async () => {
    let llamada = 0
    generateObject.mockImplementation(async (args: { schemaDescription: string }) => {
      const { cantidad } = lectura(args)
      const marca = llamada < 3 ? ['X', 'Y', 'Y'][llamada] : `Z${LETRAS[llamada]}`
      llamada++
      return { object: { questions: Array.from({ length: cantidad }, (_, j) => pregunta('multiple_choice', marca, j)) }, usage: undefined }
    })
    const r = recolector()
    const res = await generateQuiz(params(), undefined, undefined, { enVivo: r.enVivo })
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(r.preguntas).toHaveLength(10)
    expect(new Set(r.preguntas.map((p) => p.pregunta.question)).size).toBe(10)
    expect(generateObject.mock.calls.length).toBeGreaterThan(3)
    expect(res.faltan).toBe(0)
  })

  it('no repite lo que el pedido ya traía como previousQuestions', async () => {
    generateObject.mockImplementation(async (args: { schemaDescription: string }) => {
      const { cantidad } = lectura(args)
      const marca = generateObject.mock.calls.length <= 1 ? 'P' : `Q${LETRAS[generateObject.mock.calls.length]}`
      return { object: { questions: Array.from({ length: cantidad }, (_, j) => pregunta('multiple_choice', marca, j)) }, usage: undefined }
    })
    const r = recolector()
    const vieja = String(pregunta('multiple_choice', 'P', 0).question)
    const res = await generateQuiz(params({ questionCount: 3, previousQuestions: [{ question: vieja }] }), undefined, undefined, { enVivo: r.enVivo })
    expect(res.ok).toBe(true)
    expect(r.preguntas.map((p) => p.pregunta.question)).not.toContain(vieja)
  })
})

describe('generateQuiz en vivo · tipos garantizados entre lotes', () => {
  const TIPOS: QuestionType[] = ['multiple_choice', 'true_false', 'ordering']

  it('si los lotes sólo traen opción múltiple, se reservan lugares y se piden los que faltan', async () => {
    let llamada = 0
    generateObject.mockImplementation(async (args: { schemaDescription: string }) => {
      const { cantidad, tipos } = lectura(args)
      const esLaPrimeraTanda = llamada++ < 2
      const marca = `R${LETRAS[llamada]}`
      const tiposDeVuelta = esLaPrimeraTanda ? Array(cantidad).fill('multiple_choice') : Array.from({ length: cantidad }, (_, j) => tipos[j % tipos.length])
      return { object: { questions: tiposDeVuelta.map((t, j) => pregunta(t, marca, j)) }, usage: undefined }
    })
    const r = recolector()
    const res = await generateQuiz(
      params({ questionCount: 6, explicitQuestionTypes: TIPOS, tiposAGarantizar: TIPOS }),
      undefined,
      undefined,
      { enVivo: r.enVivo },
    )
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(r.preguntas).toHaveLength(6)
    expect(new Set(r.preguntas.map((p) => p.pregunta.type))).toEqual(new Set(TIPOS))
    expect(res.avisosDeTipos).toBeUndefined()
    // Ninguna se emitió y se pisó: un lugar por pregunta.
    expect(new Set(r.preguntas.map((p) => p.indice)).size).toBe(6)
  })

  it('el pedido de cada lote lleva su parte de los tipos garantizados', async () => {
    generateObject.mockImplementation(async (args: { schemaDescription: string }) => {
      const { cantidad, tipos } = lectura(args)
      return { object: { questions: Array.from({ length: cantidad }, (_, j) => pregunta(tipos[j % tipos.length], `S${LETRAS[generateObject.mock.calls.length]}`, j)) }, usage: undefined }
    })
    const r = recolector()
    await generateQuiz(params({ questionCount: 6, explicitQuestionTypes: TIPOS, tiposAGarantizar: TIPOS }), undefined, undefined, { enVivo: r.enVivo })
    const pedidos = generateObject.mock.calls.map(([a]) => String(a.prompt))
    expect(pedidos.slice(0, 2).join('\n')).toMatch(/INCLUÍ al menos una pregunta de cada uno de estos tipos: multiple_choice, ordering/)
    expect(pedidos.slice(0, 2).join('\n')).toMatch(/true_false/)
  })

  it('un tipo que no sale ni en la tanda extra va en los avisos de tipos', async () => {
    generateObject.mockImplementation(async (args: { schemaDescription: string }) => {
      const { cantidad } = lectura(args)
      return { object: { questions: Array.from({ length: cantidad }, (_, j) => pregunta(j % 2 ? 'true_false' : 'multiple_choice', `T${LETRAS[generateObject.mock.calls.length]}`, j)) }, usage: undefined }
    })
    const r = recolector()
    const res = await generateQuiz(params({ questionCount: 6, explicitQuestionTypes: TIPOS, tiposAGarantizar: TIPOS }), undefined, undefined, { enVivo: r.enVivo })
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.avisosDeTipos).toEqual([{ tipo: 'ordering', motivo: 'no-salio' }])
  })
})

describe('generateQuiz en vivo · una pregunta que no valida', () => {
  const invalida = () => ({ id: 'mala', topic: 't1', topicName: 'Oferta y demanda', question: 'Sin opciones', explanation: 'x', type: 'multiple_choice' })

  it('se reintenta sólo esa, una vez, y ocupa su lugar', async () => {
    let llamada = 0
    generateObject.mockImplementation(async (args: { schemaDescription: string }) => {
      const { cantidad } = lectura(args)
      llamada++
      if (llamada === 1) return { object: { questions: [pregunta('multiple_choice', 'V', 0), invalida(), pregunta('multiple_choice', 'V', 2)] }, usage: undefined }
      return { object: { questions: Array.from({ length: cantidad }, (_, j) => pregunta('multiple_choice', 'W', j)) }, usage: undefined }
    })
    const r = recolector()
    const res = await generateQuiz(params({ questionCount: 3 }), undefined, undefined, { enVivo: r.enVivo })
    expect(res.ok && res.faltan).toBe(0)
    expect(r.preguntas.map((p) => p.indice).sort()).toEqual([0, 1, 2])
    // Las dos llamadas: la tanda y el reintento de UNA pregunta.
    expect(generateObject).toHaveBeenCalledTimes(2)
    expect(lectura(generateObject.mock.calls[1][0]).cantidad).toBe(1)
  })

  it('si vuelve a fallar, no llega y se avisa', async () => {
    generateObject.mockImplementation(async (args: { schemaDescription: string }) => {
      const { cantidad } = lectura(args)
      const primera = generateObject.mock.calls.length === 1
      return { object: { questions: [...(primera ? [pregunta('multiple_choice', 'U', 0)] : []), ...Array.from({ length: primera ? cantidad - 1 : cantidad }, invalida)] }, usage: undefined }
    })
    const r = recolector()
    const res = await generateQuiz(params({ questionCount: 3 }), undefined, undefined, { enVivo: r.enVivo })
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.faltan).toBeGreaterThan(0)
    expect(r.preguntas.every((p) => p.pregunta.type === 'multiple_choice')).toBe(true)
    expect(r.avisos.join(' ')).toMatch(/bien armada/)
  })
})

describe('generateQuiz en vivo · modo mixto en una sola llamada', () => {
  it('reparte los lotes entre teórico y práctico y llena todos los lugares', async () => {
    generateObject.mockImplementation(async (args: { schemaDescription: string }) => {
      const { cantidad } = lectura(args)
      return { object: { questions: Array.from({ length: cantidad }, (_, j) => pregunta('multiple_choice', `N${LETRAS[generateObject.mock.calls.length]}`, j)) }, usage: undefined }
    })
    const r = recolector()
    const res = await generateQuiz(params({ mode: 'mixto', questionCount: 7 }), undefined, undefined, { enVivo: r.enVivo })
    expect(res.ok && res.faltan).toBe(0)
    expect(r.preguntas.map((p) => p.indice).sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6])
    // Una parte teórica de 4 y una práctica de 3: dos lotes, con modos distintos en el pedido.
    const modos = generateObject.mock.calls.map(([a]) => String(a.prompt).match(/MODO: ([^\n]*)/)?.[1])
    expect(new Set(modos).size).toBe(2)
  })
})

describe('respaldo por lote', () => {
  it('cada lote abre y cierra su propia fila, sin importar el orden en que terminan', async () => {
    const cierres: string[] = []
    const base = vi.fn(async (info: { de: string; a: string }) => async (resultado: { ok: boolean }) => {
      cierres.push(`${info.de}:${resultado.ok}`)
    })
    const lotes = ['a', 'b', 'c'].map(() => respaldoPorLote(base as never)!)
    const cierresPorLote = await Promise.all(lotes.map((l, i) => l({ de: `lote${i}`, a: 'gemini', error: new Error('x') })))
    // Terminan al revés.
    await (cierresPorLote[2] as (r: { ok: boolean }) => Promise<void>)({ ok: true })
    await (cierresPorLote[0] as (r: { ok: boolean }) => Promise<void>)({ ok: false })
    await (cierresPorLote[1] as (r: { ok: boolean }) => Promise<void>)({ ok: true })
    // Un cierre repetido no cuenta dos veces.
    await (cierresPorLote[1] as (r: { ok: boolean }) => Promise<void>)({ ok: true })
    expect(base).toHaveBeenCalledTimes(3)
    expect(cierres).toEqual(['lote2:true', 'lote0:false', 'lote1:true'])
  })

  it('sin respaldo configurado no hay nada que envolver', () => {
    expect(respaldoPorLote(undefined)).toBeUndefined()
  })

  it('cada lote recibe un respaldo propio (no el de la request)', async () => {
    generateObject.mockImplementation(async (args: { schemaDescription: string }) => {
      const { cantidad } = lectura(args)
      return { object: { questions: Array.from({ length: cantidad }, (_, j) => pregunta('multiple_choice', `B${LETRAS[generateObject.mock.calls.length]}`, j)) }, usage: undefined }
    })
    const alRespaldo = vi.fn(async () => undefined)
    const r = recolector()
    await generateQuiz(params(), undefined, undefined, { enVivo: r.enVivo, alRespaldo })
    const recibidos = modeloPara.mock.calls.map(([, op]) => op?.alRespaldo)
    expect(recibidos).toHaveLength(3)
    expect(new Set(recibidos).size).toBe(3)
    expect(recibidos).not.toContain(alRespaldo)
    // Y cada uno llega hasta el respaldo de la request.
    await Promise.all(recibidos.map((f) => f({ de: 'claude', a: 'gemini', error: new Error('x') })))
    expect(alRespaldo).toHaveBeenCalledTimes(3)
  })
})

describe('sin enVivo todo sigue como antes', () => {
  it('una sola llamada al modelo para 5 preguntas y la respuesta de siempre', async () => {
    generateObject.mockImplementation(async (args: { schemaDescription: string }) => {
      const { cantidad } = lectura(args)
      return { object: { questions: Array.from({ length: cantidad }, (_, j) => pregunta('multiple_choice', 'K', j)) }, usage: undefined }
    })
    const res = await generateQuiz(params({ questionCount: 5 }))
    expect(res.ok && res.questions).toHaveLength(5)
    expect(res.ok && res.faltan).toBeUndefined()
    expect(generateObject).toHaveBeenCalledTimes(1)
  })
})
