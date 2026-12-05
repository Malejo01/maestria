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

const mc = { ...base, type: 'multiple_choice', question: '¿Cuál es la capital de Francia?', options: ['París', 'Roma', 'Madrid', 'Lima'], correctAnswer: 0 } as Question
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

describe('pensarPista · estrategia (AM2)', () => {
  it('en V/F y en recuerdo el prompt es de estrategia', async () => {
    guion([BUENA, BUENA], [chequeo(false), chequeo(false)])
    await pensarPista({ question: vf })
    await pensarPista({ question: mc })
    for (const p of pistas()) expect(p.system).toContain('CÓMO PENSAR')
  })

  it('en un cálculo, no', async () => {
    guion([BUENA], [chequeo(false)])
    await pensarPista({ question: calculo })
    expect(pistas()[0].system).not.toContain('CÓMO PENSAR')
  })
})
