import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS414 — una llamada al modelo que FALLA con el `usage` adjunto al error (corte por `length`) gastó lo mismo que una que sale
 * bien: tiene que anotarse, UNA sola vez. Por sitio: un fallo con uso anota, uno sin uso no anota, un éxito anota una vez.
 * Modelo simulado: ninguna llamada real a la IA.
 */
const { generateObject } = vi.hoisted(() => ({ generateObject: vi.fn() }))
vi.mock('ai', () => ({ generateObject, generateText: vi.fn() }))
vi.mock('@/lib/modelos-ia', () => ({ modeloPara: vi.fn(() => ({ modelo: 'modelo-simulado' })) }))
vi.mock('@/lib/db', () => ({ sql: vi.fn(async () => []) }))
vi.mock('@/lib/observability', () => ({ captureAiSchemaFailure: vi.fn(), captureRouteFailure: vi.fn() }))

import { conUsoAunqueFalle, type AiSdkUsage } from './ai-usage'
import { responderComoHago } from './como-hago-ia'
import { proponerCorrecciones, type GenerarReescritura } from './corregir-tipos-server'
import { dividirParrafosConIA } from './dividir-parrafo-server'
import { proponerRubrica, sugerirCorreccion } from './ensayo-ia'
import { llamadaDeExtraccion } from './extraer-preguntas-server'
import { leerProgramaConModelo } from './leer-programa-ia'
import { corregirRespuestas, generarConsignas } from './trabajo-practico-ia'
import { verificarPregunta } from './verificar-pregunta'
import type { Question } from './types'

const GASTO = { inputTokens: 100, outputTokens: 8000, totalTokens: 8100 }
const falloConUso = () => Object.assign(new Error('No object generated'), { usage: GASTO })
const falloSinUso = () => new Error('fetch failed')
const BIEN = { inputTokens: 10, outputTokens: 20, totalTokens: 30 }

const salidas = (u: Array<AiSdkUsage | undefined>) => u.map((x) => x?.outputTokens)

beforeEach(() => {
  generateObject.mockReset()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('conUsoAunqueFalle', () => {
  it('un fallo con uso lo entrega y relanza el mismo error', async () => {
    const alUso = vi.fn()
    const error = falloConUso()
    await expect(conUsoAunqueFalle(async () => { throw error }, alUso)).rejects.toBe(error)
    expect(alUso).toHaveBeenCalledOnce()
    expect(alUso).toHaveBeenCalledWith(GASTO)
  })
  it('un fallo sin uso no anota nada', async () => {
    const alUso = vi.fn()
    await expect(conUsoAunqueFalle(async () => { throw falloSinUso() }, alUso)).rejects.toThrow('fetch failed')
    expect(alUso).not.toHaveBeenCalled()
  })
  it('un éxito no anota (lo anota quien llama, con el uso de la respuesta)', async () => {
    const alUso = vi.fn()
    await expect(conUsoAunqueFalle(async () => 7, alUso)).resolves.toBe(7)
    expect(alUso).not.toHaveBeenCalled()
  })
})

describe('ensayo-ia (sugerirCorreccion y proponerRubrica)', () => {
  const sugerencia = { materia: 'Historia', consigna: 'Explicá.', guia: '', rubrica: [{ criterio: 'a' }, { criterio: 'b' }, { criterio: 'c' }], respuesta: 'Texto.' }
  it('sugerirCorreccion: fallo con uso anota una vez', async () => {
    generateObject.mockRejectedValue(falloConUso())
    const usos: Array<AiSdkUsage | undefined> = []
    await expect(sugerirCorreccion({ ...sugerencia, onUsage: (u) => usos.push(u) })).rejects.toThrow()
    expect(salidas(usos)).toEqual([8000])
  })
  it('sugerirCorreccion: fallo sin uso no anota; éxito anota una vez', async () => {
    generateObject.mockRejectedValueOnce(falloSinUso())
    const usos: Array<AiSdkUsage | undefined> = []
    await expect(sugerirCorreccion({ ...sugerencia, onUsage: (u) => usos.push(u) })).rejects.toThrow()
    expect(usos).toEqual([])
    generateObject.mockResolvedValueOnce({ object: { criterios: [], nota: 5, devolucion: 'x' }, usage: BIEN })
    await sugerirCorreccion({ ...sugerencia, onUsage: (u) => usos.push(u) })
    expect(salidas(usos)).toEqual([20])
  })
  it('proponerRubrica: los tres casos', async () => {
    const usos: Array<AiSdkUsage | undefined> = []
    const base = { materia: 'Historia', consigna: 'Explicá.', guia: '', onUsage: (u: AiSdkUsage | undefined) => usos.push(u) }
    generateObject.mockRejectedValueOnce(falloConUso())
    await expect(proponerRubrica(base)).rejects.toThrow()
    expect(salidas(usos)).toEqual([8000])
    generateObject.mockRejectedValueOnce(falloSinUso())
    await expect(proponerRubrica(base)).rejects.toThrow()
    expect(salidas(usos)).toEqual([8000])
    generateObject.mockResolvedValueOnce({ object: { criterios: ['uno', 'dos', 'tres'] }, usage: BIEN })
    await proponerRubrica(base)
    expect(salidas(usos)).toEqual([8000, 20])
  })
})

describe('trabajo-practico-ia (generarConsignas y corregirRespuestas)', () => {
  it('generarConsignas: los tres casos', async () => {
    const usos: Array<AiSdkUsage | undefined> = []
    const base = { materia: 'Historia', area: null, temas: ['La Revolución de Mayo'], onUsage: (u: AiSdkUsage | undefined) => usos.push(u) }
    generateObject.mockRejectedValueOnce(falloConUso())
    await expect(generarConsignas(base)).rejects.toThrow()
    expect(salidas(usos)).toEqual([8000])
    generateObject.mockRejectedValueOnce(falloSinUso())
    await expect(generarConsignas(base)).rejects.toThrow()
    expect(salidas(usos)).toEqual([8000])
    generateObject.mockResolvedValueOnce({ object: { consignas: [] }, usage: BIEN })
    await generarConsignas(base)
    expect(salidas(usos)).toEqual([8000, 20])
  })
  it('corregirRespuestas: los tres casos', async () => {
    const usos: Array<AiSdkUsage | undefined> = []
    const base = { materia: 'Historia', area: null, consignas: [], respuestas: [], onUsage: (u: AiSdkUsage | undefined) => usos.push(u) }
    generateObject.mockRejectedValueOnce(falloConUso())
    await expect(corregirRespuestas(base)).rejects.toThrow()
    expect(salidas(usos)).toEqual([8000])
    generateObject.mockRejectedValueOnce(falloSinUso())
    await expect(corregirRespuestas(base)).rejects.toThrow()
    expect(salidas(usos)).toEqual([8000])
    generateObject.mockResolvedValueOnce({ object: { correcciones: [] }, usage: BIEN })
    await corregirRespuestas(base)
    expect(salidas(usos)).toEqual([8000, 20])
  })
})

describe('como-hago-ia (responderComoHago)', () => {
  const pedido = (usos: Array<AiSdkUsage | undefined>) => ({ pregunta: '¿Cómo creo un grupo?', articulos: [], onUsage: (u: AiSdkUsage | undefined) => usos.push(u) })
  it('fallo con uso anota una vez; sin uso no anota; éxito anota una vez', async () => {
    const usos: Array<AiSdkUsage | undefined> = []
    await expect(responderComoHago(pedido(usos), async () => { throw falloConUso() })).rejects.toThrow()
    expect(salidas(usos)).toEqual([8000])
    await expect(responderComoHago(pedido(usos), async () => { throw falloSinUso() })).rejects.toThrow()
    expect(salidas(usos)).toEqual([8000])
    await responderComoHago(pedido(usos), async () => ({ object: { respuesta: 'Así.', accion: null, articulo: null }, usage: BIEN }))
    expect(salidas(usos)).toEqual([8000, 20])
  })
})

describe('corregir-tipos-server (proponerCorrecciones)', () => {
  const siNo: Question = {
    id: 'q1', type: 'true_false', topic: 'divisibilidad', topicName: 'Divisibilidad',
    question: 'Aplicando el criterio de divisibilidad, ¿es el número 1.242 divisible por 9?', correctAnswer: true, explanation: '1+2+4+2 = 9.',
  }
  it('una reescritura que falla con uso anota; sin uso no; una que sale bien anota una vez', async () => {
    const usos: Array<AiSdkUsage | undefined> = []
    await proponerCorrecciones([siNo], (async () => { throw falloConUso() }) as unknown as GenerarReescritura, (u) => usos.push(u))
    expect(salidas(usos)).toEqual([8000])
    await proponerCorrecciones([siNo], (async () => { throw new Error('esquema roto') }) as unknown as GenerarReescritura, (u) => usos.push(u))
    expect(salidas(usos)).toEqual([8000])
    const bien = (async () => ({ object: { afirmacion: 'El número 1.242 es divisible por 9.', valorDeVerdad: true, topic: 'divisibilidad' }, usage: BIEN })) as unknown as GenerarReescritura
    await proponerCorrecciones([siNo], bien, (u) => usos.push(u))
    expect(salidas(usos)).toEqual([8000, 20])
  })
})

describe('extraer-preguntas-server (llamadaDeExtraccion)', () => {
  const pedido = { sistema: 's', texto: 't', archivo: null, prompt: 'p', signal: new AbortController().signal }
  it('los tres casos, con un solo aviso por llamada', async () => {
    const usos: Array<AiSdkUsage | undefined> = []
    const llamar = llamadaDeExtraccion('modelo' as never, (u) => usos.push(u))
    generateObject.mockRejectedValueOnce(falloConUso())
    await expect(llamar(pedido)).rejects.toThrow()
    expect(salidas(usos)).toEqual([8000])
    generateObject.mockRejectedValueOnce(falloSinUso())
    await expect(llamar(pedido)).rejects.toThrow()
    expect(salidas(usos)).toEqual([8000])
    generateObject.mockResolvedValueOnce({ object: { preguntas: [] }, usage: BIEN })
    await llamar(pedido)
    expect(salidas(usos)).toEqual([8000, 20])
  })
})

describe('leer-programa-ia (leerProgramaConModelo)', () => {
  it('un fallo con uso lo devuelve en `usage`; sin uso, no', async () => {
    generateObject.mockRejectedValueOnce(falloConUso())
    const a = await leerProgramaConModelo({ texto: 'Unidad 1', modelo: 'm' as never })
    expect(a).toMatchObject({ ok: false, usage: GASTO })
    generateObject.mockRejectedValueOnce(falloSinUso())
    const b = await leerProgramaConModelo({ texto: 'Unidad 1', modelo: 'm' as never })
    expect(b).toMatchObject({ ok: false })
    expect((b as { usage?: unknown }).usage).toBeUndefined()
  })
})

describe('dividir-parrafo-server (dividirParrafosConIA)', () => {
  const parrafo = 'Se estudian la oferta, la demanda y el equilibrio de mercado en competencia perfecta'
  it('un fallo con uso queda en `usos`; sin uso, no; un éxito, una vez', async () => {
    generateObject.mockRejectedValueOnce(falloConUso())
    expect((await dividirParrafosConIA([parrafo])).usos.map((u) => u?.outputTokens)).toEqual([8000])
    generateObject.mockRejectedValueOnce(falloSinUso())
    expect((await dividirParrafosConIA([parrafo])).usos).toEqual([])
    generateObject.mockResolvedValueOnce({ object: { temas: ['la oferta', 'la demanda'] }, usage: BIEN })
    expect((await dividirParrafosConIA([parrafo])).usos.map((u) => u?.outputTokens)).toEqual([20])
  })
})

describe('verificar-pregunta (alUso)', () => {
  const pregunta = { id: 'q1', type: 'multiple_choice', question: '¿Cuánto es 2 + 2?', options: ['3', '4', '5', '6'], correctAnswer: 1 } as never
  it('una llamada que falla con uso anota ese uso; sin uso, sin tokens', async () => {
    const info: Array<{ ok: boolean; usage?: AiSdkUsage }> = []
    await verificarPregunta(pregunta, { llamar: async () => { throw falloConUso() }, alUso: (i) => info.push(i) })
    expect(info.length).toBeGreaterThan(0)
    expect(info.every((i) => !i.ok && i.usage?.outputTokens === 8000)).toBe(true)
    info.length = 0
    await verificarPregunta(pregunta, { llamar: async () => { throw falloSinUso() }, alUso: (i) => info.push(i) })
    expect(info.every((i) => !i.ok && i.usage === undefined)).toBe(true)
  })
  it('una llamada que sale bien anota una vez por llamada, con su uso', async () => {
    const info: Array<{ ok: boolean; usage?: AiSdkUsage }> = []
    await verificarPregunta(pregunta, {
      llamar: async ({ tarea }) => ({ objeto: tarea === 'resolver' ? { respuesta: 'B', justificacion: 'x' } : { coherente: true, motivo: 'x' }, usage: BIEN }),
      alUso: (i) => info.push(i),
    })
    expect(info).toHaveLength(2)
    expect(info.every((i) => i.usage?.outputTokens === 20)).toBe(true)
  })
})
