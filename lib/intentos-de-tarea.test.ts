import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { MAXIMO_DE_INTENTOS } from './classrooms'
import { parseOptionalPositiveInt } from './classrooms-server'
import { intentosDelFormulario } from './intentos-de-tarea'

describe('intentosDelFormulario', () => {
  it('vacío = sin tope (null)', () => {
    expect(intentosDelFormulario('')).toEqual({ ok: true, maximo: null })
    expect(intentosDelFormulario('   ')).toEqual({ ok: true, maximo: null })
  })
  it('un entero de 1 a 1000 pasa', () => {
    expect(intentosDelFormulario('1')).toEqual({ ok: true, maximo: 1 })
    expect(intentosDelFormulario(String(MAXIMO_DE_INTENTOS))).toEqual({ ok: true, maximo: 1000 })
  })
  it('0, negativos, decimales, texto y más de 1000 se rechazan', () => {
    for (const malo of ['0', '-3', '2.5', 'abc', '1001', '1e9']) expect(intentosDelFormulario(malo).ok).toBe(false)
  })
})

describe('LS291 · un solo tope de intentos', () => {
  it('el formulario y el servidor aceptan el mismo máximo y rechazan el siguiente', () => {
    expect(intentosDelFormulario(String(MAXIMO_DE_INTENTOS))).toEqual({ ok: true, maximo: MAXIMO_DE_INTENTOS })
    expect(parseOptionalPositiveInt(MAXIMO_DE_INTENTOS)).toBe(MAXIMO_DE_INTENTOS)
    expect(intentosDelFormulario(String(MAXIMO_DE_INTENTOS + 1))).toEqual({ ok: false })
    expect(parseOptionalPositiveInt(MAXIMO_DE_INTENTOS + 1)).toBeUndefined()
  })

  it('ninguno de los dos archivos vuelve a escribir el 1000 a mano', () => {
    for (const archivo of ['lib/classrooms-server.ts', 'lib/intentos-de-tarea.ts']) {
      const codigo = readFileSync(archivo, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
      expect(codigo, archivo).not.toMatch(/\b1_?000\b/)
    }
  })
})
