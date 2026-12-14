import { describe, expect, it } from 'vitest'
import { guideRequestSchema, NOMBRE_MAXIMO, RECHAZADOS_MAXIMO_TEMAS, RECHAZADOS_MAXIMO_UNIDADES } from '@/lib/guia-pedido'

/**
 * LS286b · Las listas de lo que el docente rechazó se acumulan en la pantalla (salen de lo que generó la IA): pasarse del tope
 * NO puede dar un 400 en un flujo que antes andaba. Se recortan (los más recientes) en vez de rechazarse. Lo demás sí se rechaza.
 */
const valido = { sourceFileName: 'programa.pdf', seedUnitName: 'Unidad 1', seedTopics: ['Tema uno', 'Tema dos'] }

describe('guideRequestSchema', () => {
  it('rejectedUnitNames y rejectedTopicNames se recortan: cada nombre a 300 y la lista a los últimos 200 / 500', () => {
    const r = guideRequestSchema.safeParse({
      ...valido,
      rejectedUnitNames: Array.from({ length: 450 }, (_, i) => `Unidad ${i}`),
      rejectedTopicNames: [...Array.from({ length: 900 }, (_, i) => `Tema ${i}`), 'x'.repeat(5_000)],
    })
    expect(r.success).toBe(true)
    if (!r.success) return
    expect(r.data.rejectedUnitNames).toHaveLength(RECHAZADOS_MAXIMO_UNIDADES)
    expect(r.data.rejectedUnitNames?.at(-1)).toBe('Unidad 449')
    expect(r.data.rejectedUnitNames?.[0]).toBe('Unidad 250')
    expect(r.data.rejectedTopicNames).toHaveLength(RECHAZADOS_MAXIMO_TEMAS)
    expect(r.data.rejectedTopicNames?.at(-1)).toHaveLength(NOMBRE_MAXIMO)
  })

  it('los nombres vacíos de esas listas se descartan y los espacios se recortan', () => {
    const r = guideRequestSchema.safeParse({ ...valido, rejectedUnitNames: ['  Una  ', '', '   '] })
    expect(r.success && r.data.rejectedUnitNames).toEqual(['Una'])
  })

  it('lo que NO es una lista acumulada sigue rechazándose: ancla enorme, demasiados temas ancla, nombre de archivo enorme', () => {
    expect(guideRequestSchema.safeParse({ ...valido, seedUnitName: 'u'.repeat(301) }).success).toBe(false)
    expect(guideRequestSchema.safeParse({ ...valido, seedTopics: Array.from({ length: 21 }, (_, i) => `T${i}`) }).success).toBe(false)
    expect(guideRequestSchema.safeParse({ ...valido, sourceFileName: 'f'.repeat(501) }).success).toBe(false)
    expect(guideRequestSchema.safeParse({ ...valido, seedTopics: ['solo uno'] }).success).toBe(false)
  })
})
