/**
 * AM2: la pista con chequeo. `ai` está mockeado: la primera llamada de cada ronda es la pista
 * ({ pista }) y la que lleva `regala` en el esquema es el chequeo.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { generateObject } from 'ai'
import { MARCA_REINTENTO, TOPE_ALUMNO_MS, TOPE_CHEQUEO_MS, pensarPista, usoDelChequeo, DEFINICION_DE_REGALAR, esCerrada } from './pista-ia'
import { modeloPara } from '@/lib/modelos-ia'
import { pistaDeEstrategia } from './pista'
import type { Question } from './types'

vi.mock('ai', () => ({ generateObject: vi.fn() }))
vi.mock('@/lib/modelos-ia', async (original) => ({
  ...(await original<typeof import('@/lib/modelos-ia')>()),
  modeloPara: vi.fn(() => ({ modelo: { modelId: 'simulado' }, id: 'simulado', proveedor: 'anthropic' })),
}))

const generar = vi.mocked(generateObject)
const base = { id: 'q1', topic: 't', topicName: 'Tema', explanation: '' }
const usage = { inputTokens: 10, outputTokens: 5 }

const mc = { ...base, type: 'multiple_choice', question: 'Elegí la opción que completa la frase: la capital de Francia es ___.', options: ['París', 'Roma', 'Madrid', 'Lima'], correctAnswer: 0 } as Question
const recuerdo = { ...base, id: 'q-rec', type: 'multiple_choice', question: '¿Cuál es la capital de Francia?', options: ['París', 'Roma', 'Madrid', 'Lima'], correctAnswer: 0 } as Question
const vf = { ...base, type: 'true_false', question: 'Los murciélagos son aves.', correctAnswer: false } as Question
const abierta = { ...base, id: 'q-ab', type: 'short_answer', question: 'Nombrá la capital de Francia.', acceptedAnswers: ['París'] } as Question
const calculo = { ...base, type: 'numeric', question: '¿Cuánto es 6 × 7?', correctAnswer: 42 } as Question

const pistaOk = 'Pensá en qué ciudad aparece en los mapas de Europa occidental y cómo la descartarías.'
const BUENA = { object: { pista: pistaOk }, usage }
/** Con la variable del verificador puesta (producción y staging): todo va por el camino nuevo. */
const FUERTE = { MAESTRIA_MODELO_VERIFICAR_PREGUNTA: 'anthropic/claude-sonnet-5-5', ANTHROPIC_API_KEY: 'clave-de-prueba' }

type Llamada = { schema: { shape: Record<string, unknown> }; system: string; prompt: string }
const llamadas = () => generar.mock.calls.map((c) => c[0] as unknown as Llamada)
const esChequeo = (l: Llamada) => 'regala' in l.schema.shape
const pistas = () => llamadas().filter((l) => !esChequeo(l))
const chequeos = () => llamadas().filter(esChequeo)

/** Arma el mock: cada rol saca el próximo valor de su cola (una función es una espera/falla a medida). */
function guion(colaPistas: unknown[], colaChequeos: unknown[]) {
  generar.mockImplementation(((arg: Llamada) => {
    const cola = esChequeo(arg) ? colaChequeos : colaPistas
    const v = cola.shift()
    if (typeof v === 'function') return (v as () => Promise<unknown>)()
    return Promise.resolve(v)
  }) as never)
}
const chequeo = (regala: boolean, motivo = 'x') => ({ object: { regala, motivo }, usage })

beforeEach(() => vi.clearAllMocks())

describe('pensarPista · chequeo (AM2)', () => {
  it('si no regala, la pista pasa tal cual y se suman los tokens de las dos llamadas', async () => {
    guion([BUENA], [chequeo(false)])
    const onUsage = vi.fn()
    expect(await pensarPista({ question: abierta, onUsage, env: FUERTE })).toBe(pistaOk)
    expect(pistas()).toHaveLength(1)
    expect(chequeos()).toHaveLength(1)
    expect(onUsage).toHaveBeenCalledWith({ inputTokens: 20, outputTokens: 10, totalTokens: 30 })
  })

  it('BO1: si el chequeo dice que regala, va DIRECTO la pista general: no se rehace', async () => {
    guion([BUENA, BUENA], [chequeo(true, 'identifica la ciudad por su río'), chequeo(false)])
    const onMedida = vi.fn()
    expect(await pensarPista({ question: abierta, onMedida, env: FUERTE })).toBe(pistaDeEstrategia(abierta))
    expect(pistas()).toHaveLength(1)
    expect(chequeos()).toHaveLength(1)
    expect(pistas()[0].prompt).not.toContain(MARCA_REINTENTO)
    expect(onMedida).toHaveBeenCalledWith(expect.objectContaining({ deterministica: true, rehizo: false, regalo: true, vencio: false }))
  })

  it('BO1: lo que el chequeo local ya descarta no gasta el chequeo ni se rehace: va la general', async () => {
    guion([{ object: { pista: 'Es París, sin dudas.' }, usage }, BUENA], [chequeo(false)])
    const onMedida = vi.fn()
    expect(await pensarPista({ question: abierta, onMedida, env: FUERTE })).toBe(pistaDeEstrategia(abierta))
    expect(pistas()).toHaveLength(1)
    expect(chequeos()).toHaveLength(0)
    expect(onMedida).toHaveBeenCalledWith(expect.objectContaining({ deterministica: true, regalo: true }))
  })

  it('si el chequeo falla, va la determinística y no se rehace', async () => {
    guion([BUENA], [() => Promise.reject(new Error('503'))])
    expect(await pensarPista({ question: abierta, env: FUERTE })).toBe(pistaDeEstrategia(abierta))
    expect(pistas()).toHaveLength(1)
  })

  it('si el chequeo tarda más del tope, va la determinística', async () => {
    guion([BUENA], [() => new Promise(() => undefined)])
    const t0 = Date.now()
    expect(await pensarPista({ question: abierta, topeChequeoMs: 30, env: FUERTE })).toBe(pistaDeEstrategia(abierta))
    expect(Date.now() - t0).toBeLessThan(1000)
  })
})

describe('pensarPista · el chequeo usa la definición del juez y va sin pensamiento', () => {
  it('el chequeo define «regala» con el rodeo y desactiva el pensamiento de Anthropic', async () => {
    guion([BUENA], [chequeo(false)])
    await pensarPista({ question: abierta, env: FUERTE })
    const c = chequeos()[0] as unknown as { system: string; providerOptions: { anthropic: { thinking: { type: string } } } }
    expect(c.system).toMatch(/RODEO/)
    expect(c.system).toMatch(/sin pensar/)
    expect(c.providerOptions.anthropic.thinking).toEqual({ type: 'disabled' })
  })

  it('la pista lleva ejemplos de rodeo que no hay que hacer, también en el modo estrategia', async () => {
    guion([BUENA, BUENA], [chequeo(false), chequeo(false)])
    await pensarPista({ question: abierta, env: FUERTE })
    await pensarPista({ question: calculo, env: FUERTE })
    for (const p of pistas()) expect(p.system).toContain('Rodeos que el juez ya marcó')
  })
})

describe('pensarPista · solo las abiertas van a la IA (BO1)', () => {
  it('las cerradas (opción múltiple, V/F, otras con opciones) van a la general: ni pista ni chequeo', async () => {
    guion([BUENA, BUENA, BUENA], [chequeo(false), chequeo(false), chequeo(false)])
    const ordenar = { ...base, id: 'q-ord', type: 'ordering', question: 'Ordená.', items: ['a', 'b'], correctOrder: [0, 1] } as unknown as Question
    const multiple = { ...base, id: 'q-mr', type: 'multiple_response', question: 'Elegí.', options: ['a', 'b'], correctAnswers: [0] } as unknown as Question
    for (const question of [mc, recuerdo, vf, ordenar, multiple]) {
      const onMedida = vi.fn()
      expect(await pensarPista({ question, onMedida, env: FUERTE })).toBe(pistaDeEstrategia(question))
      expect(onMedida).toHaveBeenCalledWith(expect.objectContaining({ deterministica: true, regalo: false, vencio: false, chequeoFallo: false }))
    }
    expect(generar).not.toHaveBeenCalled()
  })

  it('esCerrada: solo numéricas, calculadas, cortas y ensayo son abiertas; todo con opciones o respuesta cerrada es cerrada', () => {
    for (const q of [abierta, calculo, { ...base, type: 'calculated' }, { ...base, type: 'essay' }] as Question[]) expect(esCerrada(q), q.type).toBe(false)
    const tipos = ['multiple_choice', 'true_false', 'multiple_response', 'matching', 'gapselect', 'ddwtos', 'missing_word', 'ordering']
    for (const type of tipos) expect(esCerrada({ ...base, type } as unknown as Question), type).toBe(true)
  })

  it('una abierta pide pista a la IA con el tipo en el prompt y chequeo', async () => {
    guion([BUENA, BUENA], [chequeo(false), chequeo(false)])
    const onMedida = vi.fn()
    expect(await pensarPista({ question: abierta, onMedida, env: FUERTE })).toBe(pistaOk)
    await pensarPista({ question: calculo, env: FUERTE })
    expect(pistas()).toHaveLength(2)
    expect(chequeos()).toHaveLength(2)
    expect(pistas()[0].prompt).toContain('TIPO DE PREGUNTA: respuesta corta')
    expect(onMedida).toHaveBeenCalledWith(expect.objectContaining({ deterministica: false }))
  })

  it('chequeoSimulado reemplaza la llamada del chequeo (sin llamar al modelo) y su rechazo da la general', async () => {
    guion([BUENA, BUENA], [])
    const simulado = vi.fn().mockResolvedValueOnce({ regala: false, motivo: 'x', modeloId: 'simulado' }).mockResolvedValueOnce({ regala: true, motivo: 'x', modeloId: 'simulado' })
    expect(await pensarPista({ question: abierta, env: FUERTE, chequeoSimulado: simulado })).toBe(pistaOk)
    expect(await pensarPista({ question: abierta, env: FUERTE, chequeoSimulado: simulado })).toBe(pistaDeEstrategia(abierta))
    expect(chequeos()).toHaveLength(0)
    expect(simulado).toHaveBeenCalledTimes(2)
  })

  it('una abierta que el chequeo rechaza da la general y lo avisa', async () => {
    guion([BUENA], [chequeo(true, 'x')])
    const onMedida = vi.fn()
    expect(await pensarPista({ question: abierta, onMedida, env: FUERTE })).toBe(pistaDeEstrategia(abierta))
    expect(onMedida).toHaveBeenCalledWith(expect.objectContaining({ deterministica: true, rehizo: false, regalo: true }))
  })

  it('con el chequeo caído, una abierta también va a la general', async () => {
    guion([BUENA], [() => Promise.reject(new Error('caído'))])
    const onMedida = vi.fn()
    expect(await pensarPista({ question: abierta, onMedida, env: FUERTE })).toBe(pistaDeEstrategia(abierta))
    expect(onMedida).toHaveBeenCalledWith(expect.objectContaining({ deterministica: true, chequeoFallo: true }))
  })
})

describe('pensarPista · sin chequeo fuerte (BO1)', () => {
  it('toda pregunta va a la pista general, sin IA, con la variable ausente o apagada', async () => {
    guion([], [])
    for (const env of [{}, { MAESTRIA_MODELO_VERIFICAR_PREGUNTA: 'ninguno' }]) {
      for (const question of [vf, recuerdo, calculo, mc]) {
        const onMedida = vi.fn()
        expect(await pensarPista({ question, onMedida, env })).toBe(pistaDeEstrategia(question))
        expect(onMedida).toHaveBeenCalledWith(expect.objectContaining({ deterministica: true }))
      }
    }
    expect(generar).not.toHaveBeenCalled()
  })
})

describe('pensarPista · el alumno no espera más de 10 s (BO1)', () => {
  it('si la pista misma no llega a tiempo, va la general y no se llama al chequeo', async () => {
    guion([() => new Promise(() => undefined)], [chequeo(false)])
    const onMedida = vi.fn()
    const t0 = Date.now()
    expect(await pensarPista({ question: abierta, topeAlumnoMs: 60, topeChequeoMs: 20, env: FUERTE, onMedida })).toBe(pistaDeEstrategia(abierta))
    expect(Date.now() - t0).toBeLessThan(1000)
    expect(chequeos()).toHaveLength(0)
    expect(onMedida).toHaveBeenCalledWith(expect.objectContaining({ deterministica: true, vencio: true }))
  })

  it('el chequeo recibe solo lo que queda del tope: pista lenta + chequeo no pasan del tope', async () => {
    guion([() => new Promise((r) => setTimeout(() => r(BUENA), 40))], [() => new Promise(() => undefined)])
    const t0 = Date.now()
    expect(await pensarPista({ question: abierta, topeAlumnoMs: 100, topeChequeoMs: 80, env: FUERTE })).toBe(pistaDeEstrategia(abierta))
    expect(Date.now() - t0).toBeLessThan(250)
  })

  it('con chequeo colgado, va la general y avisa chequeoFallo', async () => {
    guion([BUENA], [() => new Promise(() => undefined)])
    const onMedida = vi.fn()
    await pensarPista({ question: abierta, topeChequeoMs: 20, env: FUERTE, onMedida })
    expect(onMedida).toHaveBeenCalledWith(expect.objectContaining({ deterministica: true, chequeoFallo: true }))
  })

  it('una pista que pasa el chequeo se entrega y no es general', async () => {
    guion([BUENA], [chequeo(false)])
    const onMedida = vi.fn()
    expect(await pensarPista({ question: abierta, env: FUERTE, onMedida })).toBe(pistaOk)
    expect(onMedida).toHaveBeenCalledWith(expect.objectContaining({ deterministica: false, regalo: false, vencio: false }))
  })

  it('las constantes: chequeo 4 s, alumno 10 s', () => {
    expect(TOPE_CHEQUEO_MS).toBe(4000)
    expect(TOPE_ALUMNO_MS).toBe(10_000)
  })
})

describe('usoDelChequeo (BJ2, BO1d)', () => {
  it('usa el verificador de claves sólo con un modelo de Claude válido y no apagado', () => {
    expect(usoDelChequeo({})).toBe('pista')
    expect(usoDelChequeo(FUERTE)).toBe('verificar_pregunta')
    expect(usoDelChequeo({ ...FUERTE, MAESTRIA_MODELO_VERIFICAR_PREGUNTA: 'ninguno' })).toBe('pista')
  })

  it('una variable mal escrita, fuera del catálogo, de Gemini o sin clave de Claude no es chequeo fuerte', () => {
    for (const valor of ['anthropic/claude-sonet-5-5', 'basura', 'anthropic/', 'openai/gpt-5', 'google/gemini-3.1-flash-lite']) {
      expect(usoDelChequeo({ ...FUERTE, MAESTRIA_MODELO_VERIFICAR_PREGUNTA: valor }), valor).toBe('pista')
    }
    expect(usoDelChequeo({ MAESTRIA_MODELO_VERIFICAR_PREGUNTA: 'anthropic/claude-sonnet-5-5' })).toBe('pista')
  })

  it('con la variable inválida, ninguna pregunta va a la IA: pista general', async () => {
    guion([BUENA], [chequeo(false)])
    const env = { ...FUERTE, MAESTRIA_MODELO_VERIFICAR_PREGUNTA: 'anthropic/claude-sonet-5-5' }
    expect(await pensarPista({ question: abierta, env })).toBe(pistaDeEstrategia(abierta))
    expect(generar).not.toHaveBeenCalled()
  })
})

describe('BO1 · segunda ronda del chequeo', () => {
  const presidente = { ...base, type: 'multiple_choice', question: '¿Quién fue el primer presidente constitucional?', options: ['Justo José de Urquiza', 'Bernardino Rivadavia', 'Bartolomé Mitre'], correctAnswer: 0 } as Question

  it('el prompt del chequeo trae las reglas que quedan y no habla de opciones ni de V/F', () => {
    expect(DEFINICION_DE_REGALAR).toMatch(/dato de contexto que identifica/)
    expect(DEFINICION_DE_REGALAR).toMatch(/verbo, la persona/)
    expect(DEFINICION_DE_REGALAR).toMatch(/Ante la duda, regala es true/)
    expect(DEFINICION_DE_REGALAR).not.toMatch(/UNA sola viable|verdadero\/falso|opción múltiple/)
    expect(DEFINICION_DE_REGALAR).not.toMatch(/Urquiza|fuimos|íbamos/)
  })

  it('el chequeo recibe la pregunta y la respuesta correcta', async () => {
    guion([BUENA], [chequeo(false)])
    await pensarPista({ question: abierta, env: FUERTE })
    expect(chequeos()[0].prompt).toContain('PREGUNTA: Nombrá la capital de Francia.')
    expect(chequeos()[0].prompt).toContain('RESPUESTA CORRECTA: París')
  })

  it('BO1d: el chequeo usa el env del gate y va SIN respaldo (si falla Sonnet, pista general)', async () => {
    guion([BUENA], [chequeo(false)])
    await pensarPista({ question: abierta, env: FUERTE })
    const llamadasAlModelo = vi.mocked(modeloPara).mock.calls
    const delChequeo = llamadasAlModelo.find((c) => c[0] === 'verificar_pregunta')
    expect(delChequeo).toBeDefined()
    expect(delChequeo?.[1]).toEqual(expect.objectContaining({ sinRespaldo: true }))
    expect(delChequeo?.[2]).toBe(FUERTE)
  })

  it('una opción múltiple nunca llega a la IA, aunque la pista nombre un dato', async () => {
    guion([{ object: { pista: 'Pensá en la figura de Urquiza y su época.' }, usage }], [chequeo(false)])
    expect(await pensarPista({ question: presidente, env: FUERTE })).toBe(pistaDeEstrategia(presidente))
    expect(generar).not.toHaveBeenCalled()
  })
})

describe('CZ5b · el modelo no devuelve el objeto', () => {
  const sinObjeto = async () => {
    const { NoObjectGeneratedError } = await vi.importActual<typeof import('ai')>('ai')
    return new NoObjectGeneratedError({
      message: 'No object generated: could not parse the response.',
      response: { id: 'r', timestamp: new Date(), modelId: 'simulado' },
      usage: usage as never,
      finishReason: 'length',
    })
  }

  it('va la pista general, sin error ni chequeo, con el uso anotado y el aviso', async () => {
    const error = await sinObjeto()
    guion([() => Promise.reject(error)], [chequeo(false)])
    const onMedida = vi.fn()
    const onUsage = vi.fn()
    const onFalloDeObjeto = vi.fn()
    expect(await pensarPista({ question: abierta, env: FUERTE, onMedida, onUsage, onFalloDeObjeto })).toBe(pistaDeEstrategia(abierta))
    expect(chequeos()).toHaveLength(0)
    expect(onMedida).toHaveBeenCalledWith(expect.objectContaining({ deterministica: true, vencio: false, regalo: false, chequeoFallo: false }))
    expect(onUsage).toHaveBeenCalledWith(expect.objectContaining(usage))
    expect(onFalloDeObjeto).toHaveBeenCalledWith(error, 'length')
  })

  it.each(['AI_TypeValidationError', 'AI_JSONParseError'])('%s también da la general', async (name) => {
    guion([() => Promise.reject(Object.assign(new Error('mal'), { name }))], [])
    expect(await pensarPista({ question: abierta, env: FUERTE })).toBe(pistaDeEstrategia(abierta))
  })

  it.each([
    ['cuota', { name: 'AI_APICallError', statusCode: 429 }],
    ['5xx', { name: 'AI_APICallError', statusCode: 503 }],
    ['clave mal puesta', { name: 'AI_APICallError', statusCode: 401 }],
    ['sin permiso', { name: 'AI_APICallError', statusCode: 403 }],
    ['red', { name: 'TypeError', message: 'fetch failed' }],
    ['abort', { name: 'AbortError' }],
  ])('%s: lanza como antes, sin aviso de objeto', async (_caso, datos) => {
    const error = Object.assign(new Error('falló'), datos)
    guion([() => Promise.reject(error)], [])
    const onFalloDeObjeto = vi.fn()
    await expect(pensarPista({ question: abierta, env: FUERTE, onFalloDeObjeto })).rejects.toBe(error)
    expect(onFalloDeObjeto).not.toHaveBeenCalled()
  })
})

describe('CZ5b · el tope de salida según el esfuerzo de la pista', () => {
  afterEach(() => vi.unstubAllEnvs())

  it.each([
    ['', 800],
    ['ninguno', 800],
    ['bajo', 2000],
    ['medio', 2000],
  ])('MAESTRIA_ESFUERZO_PISTA=«%s» pide %i', async (esfuerzo, tope) => {
    vi.stubEnv('MAESTRIA_ESFUERZO_PISTA', esfuerzo)
    guion([BUENA], [chequeo(false)])
    await pensarPista({ question: abierta, env: FUERTE })
    expect((pistas()[0] as unknown as { maxOutputTokens: number }).maxOutputTokens).toBe(tope)
    // El chequeo va sin pensamiento: su tope no cambia.
    expect((chequeos()[0] as unknown as { maxOutputTokens: number }).maxOutputTokens).toBe(200)
  })
})
