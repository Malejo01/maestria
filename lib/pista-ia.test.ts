/**
 * AM2: la pista con chequeo. `ai` está mockeado: la primera llamada de cada ronda es la pista
 * ({ pista }) y la que lleva `regala` en el esquema es el chequeo.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { generateObject } from 'ai'
import { MARCA_REINTENTO, TOPE_ALUMNO_MS, TOPE_CHEQUEO_MS, pensarPista, senalaLaPalabraQueDecide, usoDelChequeo, nombraUnDatoDistintivoDeLaCorrecta, DEFINICION_DE_REGALAR, esCerrada } from './pista-ia'
import { pistaDeEstrategia } from './pista'
import type { Question } from './types'

vi.mock('ai', () => ({ generateObject: vi.fn() }))
vi.mock('@/lib/modelos-ia', async (original) => ({
  ...(await original<typeof import('@/lib/modelos-ia')>()),
  modeloPara: () => ({ modelo: { modelId: 'simulado' }, id: 'simulado', proveedor: 'anthropic' }),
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
const FUERTE = { MAESTRIA_MODELO_VERIFICAR_PREGUNTA: 'anthropic/claude-sonnet-5-5' }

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

  it('esCerrada: solo numéricas, calculadas, cortas y ensayo son abiertas', () => {
    for (const q of [mc, recuerdo, vf]) expect(esCerrada(q)).toBe(true)
    for (const q of [abierta, calculo]) expect(esCerrada(q)).toBe(false)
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

describe('senalaLaPalabraQueDecide (BJ2)', () => {
  it('corta los rodeos reales de la corrida 1', () => {
    expect(senalaLaPalabraQueDecide("fijate en la palabra 'todos' y pensá qué grupos ponen huevos")).toBe(true)
    expect(senalaLaPalabraQueDecide('Preguntate si la palabra "siempre" se sostiene frente a todas las agudas.')).toBe(true)
    expect(senalaLaPalabraQueDecide('Pensá si hay alguna excepción.')).toBe(true)
  })
  it('deja pasar una pista de concepto', () => {
    expect(senalaLaPalabraQueDecide('Repasá la definición de número primo y cuántos divisores tiene.')).toBe(false)
  })
})

describe('usoDelChequeo (BJ2)', () => {
  it('usa el verificador de claves sólo si tiene variable y no está apagado', () => {
    expect(usoDelChequeo({})).toBe('pista')
    expect(usoDelChequeo({ MAESTRIA_MODELO_VERIFICAR_PREGUNTA: 'anthropic/claude-sonnet-5-5' })).toBe('verificar_pregunta')
    expect(usoDelChequeo({ MAESTRIA_MODELO_VERIFICAR_PREGUNTA: 'ninguno' })).toBe('pista')
  })
})

describe('BO1 · segunda ronda del chequeo', () => {
  const presidente = { ...base, type: 'multiple_choice', question: '¿Quién fue el primer presidente constitucional?', options: ['Justo José de Urquiza', 'Bernardino Rivadavia', 'Bartolomé Mitre'], correctAnswer: 0 } as Question
  const anio = { ...base, type: 'multiple_choice', question: '¿En qué año se declaró la independencia?', options: ['1810', '1816', '1853'], correctAnswer: 1 } as Question

  it('el prompt del chequeo trae las reglas nuevas y los ejemplos negativos sin la respuesta', () => {
    expect(DEFINICION_DE_REGALAR).toMatch(/UNA sola viable/)
    expect(DEFINICION_DE_REGALAR).toMatch(/dato de contexto que identifica/)
    expect(DEFINICION_DE_REGALAR).toMatch(/verbo, la persona/)
    expect(DEFINICION_DE_REGALAR).toMatch(/Ante la duda, regala es true/)
    expect(DEFINICION_DE_REGALAR).not.toMatch(/Urquiza|fuimos|íbamos/)
  })

  it('el chequeo recibe la pregunta y la respuesta correcta', async () => {
    guion([BUENA], [chequeo(false)])
    await pensarPista({ question: abierta, env: FUERTE })
    expect(chequeos()[0].prompt).toContain('PREGUNTA: Nombrá la capital de Francia.')
    expect(chequeos()[0].prompt).toContain('RESPUESTA CORRECTA: París')
  })

  it('local: un dato distintivo de la correcta en la pista regala (nombre, año)', () => {
    expect(nombraUnDatoDistintivoDeLaCorrecta('Pensá en la figura de Urquiza.', presidente)).toBe(true)
    expect(nombraUnDatoDistintivoDeLaCorrecta('Repasá lo que pasó en 1816.', anio)).toBe(true)
  })

  it('local: lo que ya está en el enunciado o en otra opción no cuenta, ni un tema general', () => {
    expect(nombraUnDatoDistintivoDeLaCorrecta('Repasá la organización nacional y el primer presidente.', presidente)).toBe(false)
    expect(nombraUnDatoDistintivoDeLaCorrecta('Pensá en 1810 y en 1853.', anio)).toBe(false)
  })

  it('local: sin opciones (V/F, numérica) no mira nada', () => {
    expect(nombraUnDatoDistintivoDeLaCorrecta('Los murciélagos', vf)).toBe(false)
  })

  it('una opción múltiple nunca llega a la IA, aunque la pista nombre un dato', async () => {
    guion([{ object: { pista: 'Pensá en la figura de Urquiza y su época.' }, usage }], [chequeo(false)])
    expect(await pensarPista({ question: presidente, env: FUERTE })).toBe(pistaDeEstrategia(presidente))
    expect(generar).not.toHaveBeenCalled()
  })
})
