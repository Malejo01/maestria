import { describe, expect, it, vi } from 'vitest'
import { SISTEMA_COHERENCIA, esVerificable, plazoDeCoherenciaMs, leerNumero, numerosCoinciden, promptsDeVerificacion, verificarPregunta, type Llamar } from './verificar-pregunta'

const mc = {
  type: 'multiple_choice',
  question: '¿Cuánto es -3 + 5?',
  options: ['-8', '2', '8', '-2'],
  correctAnswer: 1,
  explanation: 'Sumar 5 a -3 da 2.',
}

/** Un verificador simulado: lo que contesta a ciegas y si la explicación sostiene la clave. */
const simulado = (ciego: string, sostiene = true, usage = { inputTokens: 100, outputTokens: 20 }): Llamar =>
  vi.fn(async ({ tarea }) =>
    tarea === 'resolver' ? { objeto: { respuesta: ciego, justificacion: 'cuenta' }, usage } : { objeto: { sostiene, motivo: 'porque sí' }, usage },
  )

describe('verificarPregunta', () => {
  it('coincide a ciegas y la explicación sostiene: ok', async () => {
    const r = await verificarPregunta(mc, { llamar: simulado('B') })
    expect(r.estado).toBe('ok')
    expect(r.usage).toEqual({ inputTokens: 200, outputTokens: 40 })
  })

  it('a ciegas da otra opción: mal, con lo que respondió', async () => {
    const r = await verificarPregunta(mc, { llamar: simulado('D') })
    expect(r.estado).toBe('mal')
    expect(r.respuestaDelVerificador).toBe('D) -2')
  })

  it('«ninguna» es mal', async () => {
    expect((await verificarPregunta(mc, { llamar: simulado('ninguna') })).estado).toBe('mal')
  })

  it('la explicación no sostiene la clave: mal aunque a ciegas coincida', async () => {
    const r = await verificarPregunta(mc, { llamar: simulado('B', false) })
    expect(r.estado).toBe('mal')
    expect(r.motivo).toMatch(/explicación/)
  })

  it('las dos llamadas salen a la vez y la de ciegas no ve la clave ni la explicación', async () => {
    const llamar = simulado('B')
    await verificarPregunta(mc, { llamar })
    const pedidos = (llamar as ReturnType<typeof vi.fn>).mock.calls.map(([p]) => p)
    expect(pedidos.map((p) => p.tarea).sort()).toEqual(['coherencia', 'resolver'])
    const ciego = pedidos.find((p) => p.tarea === 'resolver')!
    expect(ciego.prompt).not.toContain('Sumar 5 a -3 da 2.')
    expect(ciego.prompt).not.toMatch(/marcada como correcta/i)
    expect(ciego.prompt).toContain('B) 2')
    const coherencia = pedidos.find((p) => p.tarea === 'coherencia')!
    expect(coherencia.prompt).toContain('B) 2')
    expect(coherencia.prompt).toContain('Sumar 5 a -3 da 2.')
  })

  it('verdadero/falso', async () => {
    const vf = { type: 'true_false', question: '-2 es mayor que -5.', correctAnswer: true, explanation: 'Está más a la derecha.' }
    expect((await verificarPregunta(vf, { llamar: simulado('verdadero') })).estado).toBe('ok')
    expect((await verificarPregunta(vf, { llamar: simulado('Falso') })).estado).toBe('mal')
  })

  it('numérica: tolera redondeos y formas de escribir el número', async () => {
    const num = { type: 'numeric', question: 'Calculá 3/4 en decimal.', correctAnswer: 0.75, explanation: '3 dividido 4.' }
    expect((await verificarPregunta(num, { llamar: simulado('3/4') })).estado).toBe('ok')
    expect((await verificarPregunta(num, { llamar: simulado('0,75') })).estado).toBe('ok')
    expect((await verificarPregunta(num, { llamar: simulado('0.57') })).estado).toBe('mal')
    const pi = { type: 'numeric', question: 'Área con r = 1', correctAnswer: 3.14, explanation: 'pi' }
    expect((await verificarPregunta(pi, { llamar: simulado('3.1416') })).estado).toBe('ok')
  })

  it('una respuesta que no se puede leer: sin_verificar, no mal', async () => {
    expect((await verificarPregunta(mc, { llamar: simulado('no sé') })).estado).toBe('sin_verificar')
  })

  it('un error en una llamada: sin_verificar (si la otra no objeta)', async () => {
    const llamar: Llamar = async ({ tarea }) => {
      if (tarea === 'coherencia') throw new Error('Claude caído')
      return { objeto: { respuesta: 'B', justificacion: 'x' } }
    }
    expect((await verificarPregunta(mc, { llamar })).estado).toBe('sin_verificar')
  })

  it('un error en una llamada y la otra objeta: mal igual', async () => {
    const llamar: Llamar = async ({ tarea }) => {
      if (tarea === 'coherencia') throw new Error('Claude caído')
      return { objeto: { respuesta: 'A', justificacion: 'x' } }
    }
    expect((await verificarPregunta(mc, { llamar })).estado).toBe('mal')
  })

  it('timeout: sin_verificar a los timeoutMs, aunque la llamada nunca vuelva', async () => {
    vi.useFakeTimers()
    try {
      const llamar: Llamar = () => new Promise(() => {})
      const promesa = verificarPregunta(mc, { llamar, timeoutMs: 4000 })
      await vi.advanceTimersByTimeAsync(4001)
      expect((await promesa).estado).toBe('sin_verificar')
    } finally {
      vi.useRealTimers()
    }
  })

  describe('CB0: causa del veredicto (sólo para medir)', () => {
    it('ok y no_aplica: null', async () => {
      expect((await verificarPregunta(mc, { llamar: simulado('B') })).causa).toBeNull()
      expect((await verificarPregunta({ type: 'essay', question: 'x' }, { llamar: simulado('B') })).causa).toBeNull()
    })
    it('a ciegas dio otra respuesta: ciego', async () => {
      expect((await verificarPregunta(mc, { llamar: simulado('D') })).causa).toBe('ciego')
    })
    it('a ciegas coincide pero la explicación no sostiene: coherencia', async () => {
      expect((await verificarPregunta(mc, { llamar: simulado('B', false) })).causa).toBe('coherencia')
    })
    it('si las dos marcan mal, gana la de ciegas (como el estado de siempre)', async () => {
      expect((await verificarPregunta(mc, { llamar: simulado('D', false) })).causa).toBe('ciego')
    })
    it('una llamada vence: vencido, y sigue siendo sin_verificar', async () => {
      vi.useFakeTimers()
      try {
        const llamar: Llamar = () => new Promise(() => {})
        const promesa = verificarPregunta(mc, { llamar, timeoutMs: 4000 })
        await vi.advanceTimersByTimeAsync(4001)
        const r = await promesa
        expect(r.estado).toBe('sin_verificar')
        expect(r.causa).toBe('vencido')
      } finally {
        vi.useRealTimers()
      }
    })
    it('una llamada que falla sin vencer: sin_verificar con causa null', async () => {
      const llamar: Llamar = async ({ tarea }) => {
        if (tarea === 'resolver') throw new Error('boom')
        return { objeto: { sostiene: true, motivo: 'ok' } }
      }
      const r = await verificarPregunta(mc, { llamar })
      expect(r.estado).toBe('sin_verificar')
      expect(r.causa).toBeNull()
    })
  })

  it('tipo que no se verifica: no_aplica y no llama', async () => {
    const llamar = simulado('x')
    for (const type of ['short_answer', 'matching', 'ordering', 'essay', 'multiple_response', 'calculated']) {
      expect((await verificarPregunta({ type, question: 'x' }, { llamar })).estado).toBe('no_aplica')
    }
    expect(llamar).not.toHaveBeenCalled()
  })

  it('anota cada llamada con alUso', async () => {
    const alUso = vi.fn()
    await verificarPregunta(mc, { llamar: simulado('B'), alUso })
    expect(alUso).toHaveBeenCalledTimes(2)
    expect(alUso.mock.calls.every(([i]) => i.ok && i.usage.inputTokens === 100)).toBe(true)
  })

  it('sin modelo ni llamar: sin_verificar', async () => {
    expect((await verificarPregunta(mc)).estado).toBe('sin_verificar')
  })
})

describe('ayudas', () => {
  it('esVerificable', () => {
    expect(esVerificable({ type: 'numeric' })).toBe(true)
    expect(esVerificable({ type: 'essay' })).toBe(false)
    expect(esVerificable(null)).toBe(false)
  })
  it('leerNumero', () => {
    expect(leerNumero('-3')).toBe(-3)
    expect(leerNumero('−3')).toBe(-3)
    expect(leerNumero('1,5')).toBe(1.5)
    expect(leerNumero('-3/4')).toBe(-0.75)
    expect(leerNumero('2,5 × 10^3')).toBe(2500)
    expect(leerNumero('x = 12 cm')).toBe(12)
    expect(leerNumero('nada')).toBeNull()
  })
  it('numerosCoinciden usa la tolerancia de la pregunta si es mayor', () => {
    expect(numerosCoinciden(100, 100.4)).toBe(true)
    expect(numerosCoinciden(100, 102)).toBe(false)
    expect(numerosCoinciden(100, 102, 5)).toBe(true)
    expect(numerosCoinciden(226, 225)).toBe(false)
    expect(numerosCoinciden(226, 226)).toBe(true)
  })
  it('promptsDeVerificacion: la de ciegas no lleva la explicación', () => {
    expect(promptsDeVerificacion(mc).resolver).not.toContain(mc.explanation)
  })
})

describe('AX3 · la coherencia también mira el contenido', () => {
  const lengua = {
    type: 'multiple_choice',
    question: '¿Cómo se clasifica «revólver» según su acento?',
    options: ['Aguda', 'Grave', 'Esdrújula', 'Sobresdrújula'],
    correctAnswer: 1,
    explanation: 'Revólver es aguda porque la tónica es la última sílaba.',
  }
  it('el sistema de coherencia pide revisar datos, fechas y clasificaciones, y no cambia el de la resolución', async () => {
    const llamar = simulado('B')
    await verificarPregunta(lengua, { llamar, materia: 'Lengua' })
    const pedidos = (llamar as ReturnType<typeof vi.fn>).mock.calls.map(([p]) => p)
    const coherencia = pedidos.find((p) => p.tarea === 'coherencia')!
    const ciego = pedidos.find((p) => p.tarea === 'resolver')!
    expect(coherencia.sistema).toMatch(/falsa|inexacta/)
    expect(coherencia.sistema).toMatch(/fecha/)
    expect(coherencia.sistema).toMatch(/aguda/)
    expect(coherencia.sistema).toMatch(/sólo si estás seguro/)
    expect(coherencia.prompt).toMatch(/todo lo que está escrito/)
    expect(ciego.sistema).not.toMatch(/falsa|inexacta/)
  })
  it('sigue siendo una llamada de coherencia y una a ciegas (no se suma una tercera)', async () => {
    const llamar = simulado('B')
    await verificarPregunta(lengua, { llamar, materia: 'Lengua' })
    expect((llamar as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(2)
  })
  it('un error de contenido con la clave bien: mal, con el motivo', async () => {
    const llamar: Llamar = vi.fn(async ({ tarea }) =>
      tarea === 'resolver'
        ? { objeto: { respuesta: 'B', justificacion: 'cuenta' } }
        : { objeto: { sostiene: false, motivo: 'revólver es grave, no aguda' } },
    )
    const r = await verificarPregunta(lengua, { llamar, materia: 'Lengua' })
    expect(r.estado).toBe('mal')
    expect(r.motivo).toMatch(/error de contenido.*revólver es grave/)
  })
  it('matemática y el resto usan la coherencia de antes: mismo sistema, mismo cierre, mismo motivo, mismo plazo', async () => {
    for (const materia of ['Matemática', 'Inglés', 'Lengua Extranjera: Inglés', 'Educación Física', 'Ciencias Sociales', undefined]) {
      const llamar = simulado('B', false)
      const r = await verificarPregunta(mc, { llamar, materia })
      const coherencia = (llamar as ReturnType<typeof vi.fn>).mock.calls.map(([p]) => p).find((p) => p.tarea === 'coherencia')!
      expect(coherencia.sistema).toBe(SISTEMA_COHERENCIA)
      expect(coherencia.sistema).not.toMatch(/falsa|inexacta/)
      expect(coherencia.prompt).not.toMatch(/todo lo que está escrito/)
      expect(r.motivo).not.toMatch(/error de contenido/)
    }
    expect(plazoDeCoherenciaMs(4000)).toBe(4000)
    expect(plazoDeCoherenciaMs(4000, true)).toBe(6000)
  })
  it('matemática que hoy pasa sigue pasando (ok con a ciegas y coherencia afirmativos)', async () => {
    expect((await verificarPregunta(mc, { llamar: simulado('B') })).estado).toBe('ok')
    const num = { type: 'numeric', question: 'Calculá 3/4 + 1/4.', correctAnswer: 1, explanation: 'Los denominadores son iguales: 4/4 = 1.' }
    expect((await verificarPregunta(num, { llamar: simulado('1') })).estado).toBe('ok')
    const vf = { type: 'true_false', question: '-2 es mayor que -5.', correctAnswer: true, explanation: 'Está más a la derecha.' }
    expect((await verificarPregunta(vf, { llamar: simulado('verdadero') })).estado).toBe('ok')
  })
})

describe('AX3 · plazos separados', () => {
  /** La coherencia contesta a los `coherenciaMs`; la de ciegas, al instante. */
  const lenta = (coherenciaMs: number): Llamar =>
    vi.fn(
      ({ tarea }) =>
        new Promise<{ objeto: unknown }>((resolve) => {
          if (tarea === 'resolver') resolve({ objeto: { respuesta: 'B', justificacion: 'x' } })
          else setTimeout(() => resolve({ objeto: { sostiene: true, motivo: 'ok' } }), coherenciaMs)
        }),
    )
  it('una coherencia de 5 s entra (plazo de 6 s) aunque el de la llamada a ciegas sea de 4 s', async () => {
    vi.useFakeTimers()
    try {
      const promesa = verificarPregunta(mc, { llamar: lenta(5000), timeoutMs: 4000, materia: 'Historia' })
      await vi.advanceTimersByTimeAsync(5001)
      expect((await promesa).estado).toBe('ok')
    } finally {
      vi.useRealTimers()
    }
  })
  it('una coherencia que pasa los 6 s sale sin verificar', async () => {
    vi.useFakeTimers()
    try {
      const promesa = verificarPregunta(mc, { llamar: lenta(7000), timeoutMs: 4000, materia: 'Historia' })
      await vi.advanceTimersByTimeAsync(6001)
      expect((await promesa).estado).toBe('sin_verificar')
    } finally {
      vi.useRealTimers()
    }
  })
  it('sin revisión de contenido (matemática) la coherencia tiene el plazo de siempre: 5 s ya es tarde', async () => {
    vi.useFakeTimers()
    try {
      const promesa = verificarPregunta(mc, { llamar: lenta(5000), timeoutMs: 4000, materia: 'Matemática' })
      await vi.advanceTimersByTimeAsync(4001)
      expect((await promesa).estado).toBe('sin_verificar')
    } finally {
      vi.useRealTimers()
    }
  })
  it('el plazo de la coherencia se puede fijar aparte', async () => {
    vi.useFakeTimers()
    try {
      const promesa = verificarPregunta(mc, { llamar: lenta(3000), timeoutMs: 4000, plazoCoherenciaMs: 2000, materia: 'Historia' })
      await vi.advanceTimersByTimeAsync(2001)
      expect((await promesa).estado).toBe('sin_verificar')
    } finally {
      vi.useRealTimers()
    }
  })
})
