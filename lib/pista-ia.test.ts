/**
 * AM2: la pista con chequeo. `ai` está mockeado: la primera llamada de cada ronda es la pista
 * ({ pista }) y la que lleva `regala` en el esquema es el chequeo.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { generateObject } from 'ai'
import { MARCA_REINTENTO, pensarPista } from './pista-ia'
import { pistaDeEstrategia } from './pista'
import type { Question } from './types'

vi.mock('ai', () => ({ generateObject: vi.fn() }))
vi.mock('@/lib/modelos-ia', () => ({ modeloPara: () => ({ modelo: { modelId: 'simulado' }, id: 'simulado', proveedor: 'anthropic' }) }))

const generar = vi.mocked(generateObject)
const base = { id: 'q1', topic: 't', topicName: 'Tema', explanation: '' }
const usage = { inputTokens: 10, outputTokens: 5 }

const mc = { ...base, type: 'multiple_choice', question: 'Elegí la opción que completa la frase: la capital de Francia es ___.', options: ['París', 'Roma', 'Madrid', 'Lima'], correctAnswer: 0 } as Question
const recuerdo = { ...base, id: 'q-rec', type: 'multiple_choice', question: '¿Cuál es la capital de Francia?', options: ['París', 'Roma', 'Madrid', 'Lima'], correctAnswer: 0 } as Question
const vf = { ...base, type: 'true_false', question: 'Los murciélagos son aves.', correctAnswer: false } as Question
const calculo = { ...base, type: 'numeric', question: '¿Cuánto es 6 × 7?', correctAnswer: 42 } as Question

const pistaOk = 'Pensá en qué ciudad aparece en los mapas de Europa occidental y cómo la descartarías.'
const BUENA = { object: { pista: pistaOk }, usage }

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

describe('pensarPista · V/F y recuerdo van directo a la estrategia (AM2)', () => {
  it('en V/F y en recuerdo: pista de estrategia, sin llamar a la IA ni al chequeo y sin gasto', async () => {
    guion([BUENA, BUENA], [chequeo(false), chequeo(false)])
    const onUsage = vi.fn()
    const onMedida = vi.fn()
    expect(await pensarPista({ question: vf, onUsage, onMedida })).toBe(pistaDeEstrategia(vf))
    expect(await pensarPista({ question: recuerdo, onUsage })).toBe(pistaDeEstrategia(recuerdo))
    expect(generar).not.toHaveBeenCalled()
    expect(onUsage).toHaveBeenLastCalledWith(undefined)
    expect(onMedida).toHaveBeenCalledWith(expect.objectContaining({ deterministica: true, deEstrategia: true }))
  })

  it('el resto (un cálculo, una opción múltiple de razonar) va por la IA con chequeo', async () => {
    guion([BUENA, BUENA], [chequeo(false), chequeo(false)])
    await pensarPista({ question: calculo })
    await pensarPista({ question: mc })
    expect(pistas()).toHaveLength(2)
    expect(chequeos()).toHaveLength(2)
  })

  it('el prompt de la IA ya no tiene modo estrategia', async () => {
    guion([BUENA], [chequeo(false)])
    await pensarPista({ question: mc })
    expect(pistas()[0].system).not.toContain('CÓMO PENSAR')
  })
})

describe('AU6b · pista cortada', () => {
  it('cerrarEnOracionCompleta corta en la última oración completa cuando llega truncada', async () => {
    const { cerrarEnOracionCompleta } = await import('./pista-ia')
    expect(cerrarEnOracionCompleta('Pensá qué operación deshace la suma. Aplicala sobre ambos miembr', 'length')).toBe('Pensá qué operación deshace la suma.')
    expect(cerrarEnOracionCompleta('Pensá qué operación deshace la suma. Aplicala sobre ambos miembr', 'stop')).toBe('Pensá qué operación deshace la suma. Aplicala sobre ambos miembr')
    expect(cerrarEnOracionCompleta('Pensá en el método.', 'length')).toBe('Pensá en el método.')
    // Corte muy corto, en dígito o en abreviatura: queda como estaba.
    expect(cerrarEnOracionCompleta('Hola. Aplicala sobre ambos miembr', 'length')).toBe('Hola. Aplicala sobre ambos miembr')
    expect(cerrarEnOracionCompleta('Pensá en lo que pasa en el paso 2. Aplicala sobre ambos miembr', 'length')).toBe('Pensá en lo que pasa en el paso 2. Aplicala sobre ambos miembr')
    expect(cerrarEnOracionCompleta('Usá un método, p. ej. despejar la incógnita sobre ambos miembr', 'length')).toBe('Usá un método, p. ej. despejar la incógnita sobre ambos miembr')
    expect(cerrarEnOracionCompleta('Sin ninguna oración completa sobre ambos miembr', 'length')).toBe('Sin ninguna oración completa sobre ambos miembr')
  })

  it('pensarPista entrega la pista cortada en la última oración completa', async () => {
    guion([{ object: { pista: 'Pensá qué operación deshace la suma. Aplicala sobre ambos miembr' }, finishReason: 'length', usage }], [chequeo(false)])
    expect(await pensarPista({ question: mc })).toBe('Pensá qué operación deshace la suma.')
  })
})
