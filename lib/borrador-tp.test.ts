import { describe, expect, it } from 'vitest'
import { claveDelBorrador, estadoDeConsigna, leerBorrador, armarBorrador, VIGENCIA_MS } from './borrador-tp'

const consignas = [{ id: 'c1', tema: 'A', tipo: 'explicar' as const, enunciado: 'e', guia: 'g', criterios: ['x'] }]
const guardado = (valor: string | null) => ({ getItem: () => valor })

describe('BW5 · borrador del trabajo práctico', () => {
  it('la clave distingue materia, tipo y temas', () => {
    const a = claveDelBorrador(7, 'variado', ['Fracciones'])
    expect(a).not.toBe(claveDelBorrador(8, 'variado', ['Fracciones']))
    expect(a).not.toBe(claveDelBorrador(7, 'caso', ['Fracciones']))
    expect(a).not.toBe(claveDelBorrador(7, 'variado', ['Otro']))
    expect(a).toBe(claveDelBorrador(7, undefined, ['Fracciones']))
  })

  it('el estado de una consigna: sin empezar, empezada o lista', () => {
    expect(estadoDeConsigna('  ', 20)).toBe('sin_empezar')
    expect(estadoDeConsigna('abc', 20)).toBe('empezada')
    // 5 palabras pero menos de 20 caracteres: sigue incompleta (el servidor la rechazaría).
    expect(estadoDeConsigna('sí es la de él', 20)).toBe('empezada')
    // 20 caracteres pero 3 palabras: incompleta.
    expect(estadoDeConsigna('extraordinariamente larguísimas palabras', 20)).toBe('empezada')
    expect(estadoDeConsigna(' una respuesta con detalle suficiente ', 20)).toBe('lista')
  })

  it('arma y lee un borrador vigente', () => {
    const ahora = 1_000_000
    const b = armarBorrador({ consignas, textos: { c1: 'hola' }, firma: 'f', emitidoEn: 5, ahora })
    expect(leerBorrador(guardado(JSON.stringify(b)), 'k', ahora + 1000)?.textos).toEqual({ c1: 'hola' })
  })

  it('descarta uno vencido, roto o de otra forma', () => {
    const b = armarBorrador({ consignas, textos: {}, firma: 'f', emitidoEn: 5, ahora: 0 })
    expect(leerBorrador(guardado(JSON.stringify(b)), 'k', VIGENCIA_MS + 1)).toBeNull()
    expect(leerBorrador(guardado('{no es json'), 'k', 0)).toBeNull()
    expect(leerBorrador(guardado(JSON.stringify({ version: 1 })), 'k', 0)).toBeNull()
    expect(leerBorrador(guardado(null), 'k', 0)).toBeNull()
  })
})
