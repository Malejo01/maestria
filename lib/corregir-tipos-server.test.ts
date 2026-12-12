import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS334 · `proponerCorrecciones`: primero la regla (sin IA), después el modelo; una por pregunta marcada, de a una. Si TODAS las
 * llamadas fallan porque la IA no responde, lanza (no devuelve propuestas vacías con «probá más tarde»). No escribe nada.
 */
vi.mock('ai', () => ({ generateObject: vi.fn() }))
vi.mock('@/lib/modelos-ia', () => ({ modeloPara: vi.fn(() => ({ modelo: {} })) }))

import { proponerCorrecciones, type GenerarReescritura } from './corregir-tipos-server'
import type { Question } from './types'

const siNo: Question = {
  id: 'q1', type: 'true_false', topic: 'divisibilidad', topicName: 'Divisibilidad',
  question: 'Aplicando el criterio de divisibilidad, ¿es el número 1.242 divisible por 9?', correctAnswer: true, explanation: '1+2+4+2 = 9.',
}
const bien: Question = {
  id: 'q4', type: 'true_false', topic: 'divisibilidad', topicName: 'Divisibilidad', question: 'El número 1.242 es divisible por 9.', correctAnswer: true, explanation: 'Sí.',
}
const comoValor: Question = {
  id: 'q3', type: 'short_answer', topic: 'inecuaciones', topicName: 'Inecuaciones',
  question: 'Determiná el valor de x que satisface 3x + 4 ≤ 10.', acceptedAnswers: ['x <= 2'], explanation: '3x ≤ 6.',
}

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})

describe('proponerCorrecciones', () => {
  it('una pregunta que ya encaja no genera propuesta ni llama al modelo', async () => {
    const generar = vi.fn()
    expect(await proponerCorrecciones([bien], generar as unknown as GenerarReescritura)).toEqual([])
    expect(generar).not.toHaveBeenCalled()
  })

  it('el modelo propone una afirmación y la verifica: queda como reescritura de IA con el mismo valor de verdad', async () => {
    const generar = vi.fn(async () => ({ object: { afirmacion: 'El número 1.242 es divisible por 9.', valorDeVerdad: true, topic: 'divisibilidad' } }))
    const [p] = await proponerCorrecciones([siNo], generar as unknown as GenerarReescritura)
    expect(p).toMatchObject({ indice: 0, via: 'ia', problema: 'vf-pregunta-si-no' })
    expect(p.despues).toMatchObject({ type: 'true_false', correctAnswer: true, question: 'El número 1.242 es divisible por 9.' })
  })

  it('si la IA cambia el valor de verdad, no hay corrección y se dice por qué', async () => {
    const generar = vi.fn(async () => ({ object: { afirmacion: 'El número 1.242 no es divisible por 9.', valorDeVerdad: false, topic: 'divisibilidad' } }))
    const [p] = await proponerCorrecciones([siNo], generar as unknown as GenerarReescritura)
    expect(p.despues).toBeNull()
    expect(p.motivo).toMatch(/valor de verdad/)
  })

  it('una salida ilegible del modelo no se aplica', async () => {
    const generar = vi.fn(async () => ({ object: { cualquier: 'cosa' } }))
    const [p] = await proponerCorrecciones([siNo], generar as unknown as GenerarReescritura)
    expect(p.despues).toBeNull()
    expect(p.motivo).toMatch(/no se pudo leer/)
  })

  it('un caso que arregla la regla no llama al modelo', async () => {
    const generar = vi.fn()
    const [p] = await proponerCorrecciones([comoValor], generar as unknown as GenerarReescritura)
    expect(p).toMatchObject({ indice: 0, via: 'regla' })
    expect(p.despues).not.toBeNull()
    expect(generar).not.toHaveBeenCalled()
  })

  it('reporta el uso de cada llamada al modelo', async () => {
    const usage = { inputTokens: 10, outputTokens: 5 }
    const generar = vi.fn(async () => ({ object: { afirmacion: 'El número 1.242 es divisible por 9.', valorDeVerdad: true, topic: 'divisibilidad' }, usage }))
    const onUsage = vi.fn()
    await proponerCorrecciones([siNo], generar as unknown as GenerarReescritura, onUsage)
    expect(onUsage).toHaveBeenCalledWith(usage)
  })

  it('un fallo suelto del modelo deja esa propuesta sin corrección y sigue con las demás', async () => {
    const generar = vi.fn()
      .mockRejectedValueOnce(new Error('respuesta rara'))
      .mockResolvedValueOnce({ object: { afirmacion: 'El número 1.242 es divisible por 9.', valorDeVerdad: true, topic: 'divisibilidad' } })
    const r = await proponerCorrecciones([siNo, { ...siNo, id: 'q9' }], generar as unknown as GenerarReescritura)
    expect(r[0].despues).toBeNull()
    expect(r[0].motivo).toMatch(/La IA no respondió/)
    expect(r[1].despues).not.toBeNull()
  })

  it('si TODAS las llamadas fallan por la IA caída, lanza el último error en vez de devolver propuestas vacías', async () => {
    const caida = Object.assign(new Error('Service Unavailable'), { statusCode: 503 })
    const generar = vi.fn().mockRejectedValue(caida)
    await expect(proponerCorrecciones([siNo, { ...siNo, id: 'q9' }], generar as unknown as GenerarReescritura)).rejects.toBe(caida)
  })
})
