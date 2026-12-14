import { describe, expect, it } from 'vitest'
import { leerCampo, mensajeDeCampo, nombreDePersonaLimpio, sinControles, textoSeguro, tieneControles } from '@/lib/texto-de-campo'

describe('LS404 · tieneControles / sinControles', () => {
  it('una línea: rechaza nulo, tabulación, salto de línea, DEL, C1 y separadores de línea', () => {
    for (const c of ['\u0000', '\t', '\n', '\r', '\u001F', '\u007F', '\u0085', '\u009F', '\u2028', '\u2029']) {
      expect(tieneControles(`a${c}b`)).toBe(true)
    }
  })
  it('varias líneas: deja pasar salto de línea, retorno y tabulación; sigue rechazando el resto', () => {
    expect(tieneControles('uno\ndos\r\ntres\tcuatro', true)).toBe(false)
    for (const c of ['\u0000', '\u0008', '\u000B', '\u000C', '\u001B', '\u007F', '\u0085', '\u2028']) {
      expect(tieneControles(`a${c}b`, true)).toBe(true)
    }
  })
  it('texto común con tildes, ñ, emojis y signos no cuenta como control', () => {
    expect(tieneControles('Año 3.º «A» — ñandú 😀 ¿qué?')).toBe(false)
  })
  it('sinControles quita lo que se rechaza y deja el resto', () => {
    expect(sinControles('a\u0000b\u007Fc\nd')).toBe('abcd')
    expect(sinControles('a\u0000b\nc', true)).toBe('ab\nc')
  })
})

describe('LS404 · leerCampo', () => {
  it('recorta los bordes y mide después del trim', () => {
    expect(leerCampo('  3° A  ', { max: 4 })).toEqual({ ok: true, valor: '3° A' })
    expect(leerCampo('  12345  ', { max: 4 })).toEqual({ ok: false, motivo: 'largo' })
  })
  it('obligatorio: vacío o sólo espacios no vale; opcional: vale como cadena vacía', () => {
    expect(leerCampo('   ', { max: 10, obligatorio: true })).toEqual({ ok: false, motivo: 'vacio' })
    expect(leerCampo(undefined, { max: 10, obligatorio: true })).toEqual({ ok: false, motivo: 'vacio' })
    expect(leerCampo('   ', { max: 10 })).toEqual({ ok: true, valor: '' })
    expect(leerCampo(null, { max: 10 })).toEqual({ ok: true, valor: '' })
  })
  it('lo que no es texto no vale', () => {
    for (const malo of [5, true, {}, [], ['a']]) expect(leerCampo(malo, { max: 10 })).toEqual({ ok: false, motivo: 'tipo' })
  })
  it('los controles ganan sobre el largo, y un control en el medio se rechaza', () => {
    expect(leerCampo('a\u0000b', { max: 10 })).toEqual({ ok: false, motivo: 'controles' })
    expect(leerCampo('uno\ndos', { max: 10 })).toEqual({ ok: false, motivo: 'controles' })
    expect(leerCampo('uno\ndos', { max: 10, variasLineas: true })).toEqual({ ok: true, valor: 'uno\ndos' })
  })
  it('los mensajes salen de lib/textos.ts', () => {
    expect(mensajeDeCampo('largo', 80)).toContain('80')
    expect(mensajeDeCampo('controles', 80)).toMatch(/caracteres/)
    expect(mensajeDeCampo('vacio', 80)).toMatch(/vacío/)
  })
})

describe('LS404 · textoSeguro (Zod)', () => {
  it('recorta, mide y rechaza controles', () => {
    const campo = textoSeguro({ max: 5 })
    expect(campo.parse('  abc ')).toBe('abc')
    expect(campo.safeParse('abcdef').success).toBe(false)
    expect(campo.safeParse('a\u0007b').success).toBe(false)
    expect(campo.safeParse(12).success).toBe(false)
  })
  it('obligatorio rechaza lo que queda vacío', () => {
    expect(textoSeguro({ max: 5, obligatorio: true }).safeParse('   ').success).toBe(false)
    expect(textoSeguro({ max: 5 }).safeParse('   ').success).toBe(true)
  })
})

describe('LS404 · nombreDePersonaLimpio', () => {
  it('saca los controles, junta los espacios, recorta y respeta el tope', () => {
    expect(nombreDePersonaLimpio('  Ana\u0000  Pérez\n\tGómez ', 80)).toBe('Ana Pérez Gómez')
    expect(nombreDePersonaLimpio('a'.repeat(100), 80)).toHaveLength(80)
  })
  it('lo que no es texto, o sólo son controles, da vacío', () => {
    expect(nombreDePersonaLimpio({ a: 1 }, 80)).toBe('')
    expect(nombreDePersonaLimpio(['Ana'], 80)).toBe('')
    expect(nombreDePersonaLimpio('\u0000\u0007', 80)).toBe('')
  })
})
