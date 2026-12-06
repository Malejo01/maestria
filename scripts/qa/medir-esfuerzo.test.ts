import { describe, expect, it } from 'vitest'
import { elegir, percentil, puntuarLectura, tokensDe, tutea, variablesDeVercel } from './medir-esfuerzo'

describe('medir-esfuerzo · piezas puras', () => {
  it('tutea', () => {
    expect(tutea('Puedes probar con 6 x 5')).toBe(true)
    expect(tutea('Fíjate en la pendiente')).toBe(true)
    expect(tutea('Probá con 6 x 5 y fijate en tu cuaderno')).toBe(false)
    expect(tutea('Recordá la definición. Tu respuesta')).toBe(false)
  })
  it('percentil', () => {
    expect(percentil([], 0.5)).toBe(0)
    expect(percentil([5, 1, 3], 0.5)).toBe(3)
  })
  it('tokensDe suma el pensamiento a la salida si el total no lo incluye', () => {
    expect(tokensDe({ inputTokens: 10, outputTokens: 100 })).toEqual({ entrada: 10, salida: 100 })
    expect(tokensDe({ inputTokens: 10, outputTokens: 50, outputTokenDetails: { textTokens: 50, reasoningTokens: 70 } })).toEqual({ entrada: 10, salida: 120 })
    expect(tokensDe(undefined)).toEqual({ entrada: 0, salida: 0 })
  })
  it('elegir: la más rápida salvo mejora de 5 puntos con hasta 2 s más', () => {
    const f = (variante: 'ninguno' | 'bajo' | 'medio', p50: number, calidad: number | null) => ({ variante, p50, calidad })
    expect(elegir([f('ninguno', 1000, 80), f('bajo', 2500, 84), f('medio', 3100, 90)])?.variante).toBe('ninguno')
    expect(elegir([f('ninguno', 1000, 80), f('bajo', 2500, 85), f('medio', 3500, 99)])?.variante).toBe('bajo')
    expect(elegir([f('ninguno', 1000, 80), f('bajo', 3100, 95)])?.variante).toBe('ninguno')
    expect(elegir([f('ninguno', 1000, null), f('bajo', 1500, 95)])?.variante).toBe('ninguno')
    expect(elegir([])).toBeNull()
  })
  it('variables para Vercel', () => {
    const l = variablesDeVercel(['pista', 'corregir', 'evaluar_calidad'], { pista: 'bajo', devolucion: 'medio' })
    expect(l).toContain('MAESTRIA_MODELO_PISTA=anthropic/claude-haiku-5-5')
    expect(l.some((x) => x.includes('EVALUAR_CALIDAD'))).toBe(false)
    expect(l).toContain('MAESTRIA_ESFUERZO_PISTA=bajo')
    expect(l.find((x) => x.startsWith('MAESTRIA_ESFUERZO_CORREGIR=medio'))).toContain('sin medir')
    expect(l[l.length - 1]).toBe('MAESTRIA_MODELO_RESPALDO=google/gemini-3.1-flash-lite')
  })
  it('puntuarLectura', () => {
    const esp = { unidades: 2, temas: ['fuerza', 'caída libre'] }
    const u = [{ name: 'Unidad 1', topics: [{ name: 'Caida libre' }] }, { name: 'Unidad 2', topics: [{ name: 'Fuerza neta' }] }]
    expect(puntuarLectura(u, esp)).toMatchObject({ unidades: 2, cobertura: 1, buena: true })
    expect(puntuarLectura(u.slice(0, 1), esp).buena).toBe(false)
  })
})
