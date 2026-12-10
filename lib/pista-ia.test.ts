/**
 * AM2: la pista con chequeo. `ai` está mockeado: la primera llamada de cada ronda es la pista
 * ({ pista }) y la que lleva `regala` en el esquema es el chequeo.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { generateObject } from 'ai'
import { MARCA_REINTENTO, TOPE_CHEQUEO_MS, TOPE_TOTAL_MS, pensarPista, senalaLaPalabraQueDecide, usoDelChequeo } from './pista-ia'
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
    expect(await pensarPista({ question: mc, onUsage })).toBe(pistaOk)
    expect(pistas()).toHaveLength(1)
    expect(chequeos()).toHaveLength(1)
    expect(onUsage).toHaveBeenCalledWith({ inputTokens: 20, outputTokens: 10, totalTokens: 30 })
  })

  it('si regala, se rehace una vez pasando el motivo', async () => {
    guion([BUENA, { object: { pista: 'Pensá en el mapa de Europa y en qué río cruza la capital.' }, usage }], [chequeo(true, 'identifica la ciudad por su río'), chequeo(false)])
    const r = await pensarPista({ question: mc })
    expect(r).toBe('Pensá en el mapa de Europa y en qué río cruza la capital.')
    expect(pistas()).toHaveLength(2)
    expect(pistas()[1].prompt).toContain(MARCA_REINTENTO)
    expect(pistas()[1].prompt).toContain('identifica la ciudad por su río')
    expect(pistas()[0].prompt).not.toContain(MARCA_REINTENTO)
  })

  it('si vuelve a regalar, va la pista de estrategia determinística', async () => {
    guion([BUENA, BUENA], [chequeo(true, 'a'), chequeo(true, 'b')])
    expect(await pensarPista({ question: mc })).toBe(pistaDeEstrategia(mc))
    expect(pistas()).toHaveLength(2)
  })

  it('lo que el chequeo local ya descarta no gasta el chequeo y se rehace', async () => {
    guion([{ object: { pista: 'Es París, sin dudas.' }, usage }, BUENA], [chequeo(false)])
    expect(await pensarPista({ question: mc })).toBe(pistaOk)
    expect(pistas()).toHaveLength(2)
    expect(chequeos()).toHaveLength(1)
  })

  it('si el chequeo falla, va la determinística y no se rehace', async () => {
    guion([BUENA], [() => Promise.reject(new Error('503'))])
    expect(await pensarPista({ question: mc })).toBe(pistaDeEstrategia(mc))
    expect(pistas()).toHaveLength(1)
  })

  it('si el chequeo tarda más del tope, va la determinística', async () => {
    guion([BUENA], [() => new Promise(() => undefined)])
    const t0 = Date.now()
    expect(await pensarPista({ question: mc, topeChequeoMs: 30 })).toBe(pistaDeEstrategia(mc))
    expect(Date.now() - t0).toBeLessThan(1000)
  })
})

describe('pensarPista · el chequeo usa la definición del juez y va sin pensamiento', () => {
  it('el chequeo define «regala» con el rodeo y desactiva el pensamiento de Anthropic', async () => {
    guion([BUENA], [chequeo(false)])
    await pensarPista({ question: mc })
    const c = chequeos()[0] as unknown as { system: string; providerOptions: { anthropic: { thinking: { type: string } } } }
    expect(c.system).toMatch(/RODEO/)
    expect(c.system).toMatch(/sin pensar/)
    expect(c.providerOptions.anthropic.thinking).toEqual({ type: 'disabled' })
  })

  it('la pista lleva ejemplos de rodeo que no hay que hacer, también en el modo estrategia', async () => {
    guion([BUENA, BUENA], [chequeo(false), chequeo(false)])
    await pensarPista({ question: mc })
    await pensarPista({ question: calculo })
    for (const p of pistas()) expect(p.system).toContain('Rodeos que el juez ya marcó')
  })
})

describe('pensarPista · todas las preguntas van a la IA (BJ2)', () => {
  it('V/F y recuerdo: pista de la IA con chequeo, con el tipo y las opciones en el prompt', async () => {
    guion([BUENA, BUENA], [chequeo(false), chequeo(false)])
    const onMedida = vi.fn()
    expect(await pensarPista({ question: vf, onMedida, env: FUERTE })).toBe(pistaOk)
    expect(await pensarPista({ question: recuerdo, env: FUERTE })).toBe(pistaOk)
    expect(pistas()).toHaveLength(2)
    expect(chequeos()).toHaveLength(2)
    expect(pistas()[0].prompt).toContain('TIPO DE PREGUNTA: verdadero o falso')
    expect(pistas()[1].prompt).toContain('TIPO DE PREGUNTA: opción múltiple')
    expect(pistas()[1].prompt).toContain('París | Roma')
    expect(onMedida).toHaveBeenCalledWith(expect.objectContaining({ deterministica: false }))
  })

  it('el prompt pide una pista específica y en V/F no inclinar', async () => {
    guion([BUENA], [chequeo(false)])
    await pensarPista({ question: vf, env: FUERTE })
    expect(pistas()[0].system).toContain('ESPECÍFICA de esta pregunta')
    expect(pistas()[0].system).toContain('no inclines hacia verdadero ni hacia falso')
  })

  it('la estrategia es solo respaldo: dos rechazos en V/F dan la de estrategia y lo avisan', async () => {
    guion([BUENA, BUENA], [chequeo(true, 'x'), chequeo(true, 'x')])
    const onMedida = vi.fn()
    expect(await pensarPista({ question: vf, onMedida, env: FUERTE })).toBe(pistaDeEstrategia(vf))
    expect(onMedida).toHaveBeenCalledWith(expect.objectContaining({ deterministica: true, rehizo: true }))
  })

  it('con el chequeo caído, en recuerdo, también respaldo', async () => {
    guion([BUENA], [() => Promise.reject(new Error('caído'))])
    const onMedida = vi.fn()
    expect(await pensarPista({ question: recuerdo, onMedida, env: FUERTE })).toBe(pistaDeEstrategia(recuerdo))
    expect(onMedida).toHaveBeenCalledWith(expect.objectContaining({ deterministica: true, chequeoFallo: true }))
  })

  it('un cálculo y una opción múltiple de razonar siguen por la IA con chequeo', async () => {
    guion([BUENA, BUENA], [chequeo(false), chequeo(false)])
    await pensarPista({ question: calculo })
    await pensarPista({ question: mc })
    expect(pistas()).toHaveLength(2)
    expect(chequeos()).toHaveLength(2)
  })
})

describe('pensarPista · sin chequeo fuerte (BJ2)', () => {
  it('V/F y puro recuerdo vuelven a la estrategia fija, sin IA, con la variable ausente o apagada', async () => {
    guion([], [])
    for (const env of [{}, { MAESTRIA_MODELO_VERIFICAR_PREGUNTA: 'ninguno' }]) {
      const onMedida = vi.fn()
      expect(await pensarPista({ question: vf, onMedida, env })).toBe(pistaDeEstrategia(vf))
      expect(await pensarPista({ question: recuerdo, env })).toBe(pistaDeEstrategia(recuerdo))
      expect(onMedida).toHaveBeenCalledWith(expect.objectContaining({ deterministica: true }))
    }
    expect(generar).not.toHaveBeenCalled()
  })

  it('el resto de los tipos sigue por la IA con chequeo', async () => {
    guion([BUENA, BUENA], [chequeo(false), chequeo(false)])
    await pensarPista({ question: calculo, env: {} })
    await pensarPista({ question: mc, env: {} })
    expect(pistas()).toHaveLength(2)
    expect(chequeos()).toHaveLength(2)
  })
})

describe('pensarPista · tope total (BJ2)', () => {
  it('si pista + chequeo ya pasaron el tope total, no se rehace: va la de respaldo', async () => {
    guion([() => new Promise((r) => setTimeout(() => r(BUENA), 40))], [chequeo(true, 'regala')])
    const onMedida = vi.fn()
    expect(await pensarPista({ question: mc, topeTotalMs: 10, env: FUERTE, onMedida })).toBe(pistaDeEstrategia(mc))
    expect(pistas()).toHaveLength(1)
    expect(onMedida).toHaveBeenCalledWith(expect.objectContaining({ deterministica: true, rehizo: false }))
  })

  it('dentro del tope total, sí se rehace', async () => {
    guion([BUENA, BUENA], [chequeo(true, 'regala'), chequeo(false)])
    await pensarPista({ question: mc, env: FUERTE })
    expect(pistas()).toHaveLength(2)
  })

  it('las constantes: chequeo 4 s, total 6 s', () => {
    expect(TOPE_CHEQUEO_MS).toBe(4000)
    expect(TOPE_TOTAL_MS).toBe(6000)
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
