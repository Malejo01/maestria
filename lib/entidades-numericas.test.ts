import { describe, expect, it } from 'vitest'
import { caracterDeCodigo } from '@/lib/caracter-seguro'
import { textoDeHtmlDeWord } from '@/lib/html-de-word'
import { leerXml } from '@/lib/moodle-xml-validar'
import { htmlATexto, importarMoodleXml } from '@/lib/importar-moodle'

/**
 * LS286 · Una entidad numérica fuera de rango (`&#x110000;`, `&#99999999999;`) hacía lanzar `String.fromCodePoint` (RangeError):
 * en el Word de un programa mandaba el archivo al 422, y en el Moodle XML dejaba la pantalla de importar en «Leyendo…» para siempre.
 */
describe('caracterDeCodigo', () => {
  it('un código válido da su carácter; uno fuera de rango, de sustitutos o 0, nada', () => {
    expect(caracterDeCodigo(0x41)).toBe('A')
    expect(caracterDeCodigo(0x1f600)).toBe('😀')
    for (const malo of [0x110000, 99999999999, -1, NaN, 0xd800, 0]) expect(caracterDeCodigo(malo)).toBeNull()
  })
})

describe('entidades numéricas fuera de rango', () => {
  it('Word: una celda que dice literalmente «&#1114112;» no tira el archivo', () => {
    expect(() => textoDeHtmlDeWord('<table><tr><td>&amp;#1114112;</td><td>b</td></tr></table>')).not.toThrow()
    expect(textoDeHtmlDeWord('<p>&#x110000;</p>')).toContain('&#x110000;')
  })

  it('Moodle XML: leerXml no lanza y avisa del problema', () => {
    expect(() => leerXml('<a>&#x110000;</a>')).not.toThrow()
    expect(() => leerXml('<a b="&#99999999999;"/>')).not.toThrow()
    expect(leerXml('<a>&#x110000;</a>').problemas.length).toBeGreaterThan(0)
  })

  it('Moodle: htmlATexto e importarMoodleXml con una entidad inválida no lanzan', () => {
    expect(htmlATexto('<p>a &#x110000; b</p>')).toBe('a &#x110000; b')
    const xml = '<quiz><question type="shortanswer"><name><text>n</text></name><questiontext format="html"><text>&#x110000;</text></questiontext><answer fraction="100"><text>1</text></answer></question></quiz>'
    expect(() => importarMoodleXml(xml)).not.toThrow()
  })

  it('lo que ya andaba sigue andando: entidades válidas y un DOCTYPE con ENTITY se rechaza sin expandir nada', () => {
    expect(textoDeHtmlDeWord('<p>caf&#233; &#x41; &amp; &lt;</p>')).toBe('café A & <')
    expect(htmlATexto('<p>caf&#233; &#x41;</p>')).toBe('café A')
    const r = leerXml('<?xml version="1.0"?><!DOCTYPE a [<!ENTITY x "y">]><a>&x;</a>')
    expect(r.raiz).toBeNull()
    expect(r.problemas.length).toBeGreaterThan(0)
  })
})
