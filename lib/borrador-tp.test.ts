import { describe, expect, it, vi } from 'vitest'
import { borrarBorradoresDelNavegador, claveDelBorrador, estadoDeConsigna, leerBorrador, armarBorrador, VIGENCIA_MS } from './borrador-tp'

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

describe('DA2 · borrarBorradoresDelNavegador', () => {
  it('borra solo las claves de borradores y no toca otras', () => {
    const datos: Record<string, string> = {
      [claveDelBorrador(1, 'caso', ['a'])]: 'x',
      [claveDelBorrador(2, undefined, [])]: 'y',
      'maestria:otra-cosa': 'z',
      'maestria:tp-borrador': 'sin dos puntos',
      tema: 'oscuro',
    }
    const almacen = {
      get length() { return Object.keys(datos).length },
      key: (i: number) => Object.keys(datos)[i] ?? null,
      removeItem: (k: string) => { delete datos[k] },
    }
    borrarBorradoresDelNavegador(almacen)
    expect(Object.keys(datos).sort()).toEqual(['maestria:otra-cosa', 'maestria:tp-borrador', 'tema'])
  })

  it('P3-18: también borra las cookies de la foto de «Qué cambió», y solo esas', () => {
    const escritas: string[] = []
    vi.stubGlobal('document', {
      get cookie() {
        return 'maestria_cookies=si; maestria_foto_7=1.a.0'
      },
      set cookie(v: string) {
        escritas.push(v.split(';')[0])
      },
    })
    // Sin almacén (o con uno roto) las cookies se borran igual.
    borrarBorradoresDelNavegador(null)
    vi.unstubAllGlobals()
    expect(escritas).toEqual(['maestria_foto_7='])
  })

  it('sin almacén o con uno que falla no rompe', () => {
    expect(() => borrarBorradoresDelNavegador(null)).not.toThrow()
    const roto = { get length(): number { throw new Error('x') }, key: () => null, removeItem: () => {} }
    expect(() => borrarBorradoresDelNavegador(roto)).not.toThrow()
  })
})
