import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Ningún archivo de texto del repo tiene un byte de control, salvo tabulación,
 * salto de línea y retorno de carro. Un `\b` escrito como 0x08 en una regex
 * pasó una vez inadvertido y rompió «diagnóstico o práctica».
 *
 * Mira lo versionado y también lo nuevo todavía sin versionar (que no esté
 * ignorado), para atraparlo antes del commit. El mensaje dice archivo:línea y
 * el código del byte; nunca el contenido de la línea.
 */
const EXTENSIONES = /\.(ts|tsx|sql|md|css|json)$/i
const PERMITIDOS = new Set([0x09, 0x0a, 0x0d])
// Los mismos bytes que `controlesEn` marca: menores que 0x20 salvo tab, LF y CR, y DEL.
const CON_CONTROL = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/

function archivos(): string[] {
  return execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' })
    .split('\0')
    .filter((f) => f && EXTENSIONES.test(f))
}

/** Los hallazgos de un texto en bytes: «línea N: byte 0x08». Puro, para probarlo. */
export function controlesEn(bytes: Uint8Array): string[] {
  const hallazgos: string[] = []
  let linea = 1
  for (const byte of bytes) {
    if (byte === 0x0a) linea += 1
    else if ((byte < 0x20 || byte === 0x7f) && !PERMITIDOS.has(byte)) {
      hallazgos.push(`línea ${linea}: byte 0x${byte.toString(16).padStart(2, '0')}`)
    }
  }
  return hallazgos
}

describe('el detector de caracteres de control', () => {
  it('la descarte rápida y el recorrido por bytes coinciden en todos los bytes', () => {
    for (let b = 0; b < 256; b++) {
      const marcado = controlesEn(Buffer.from([b])).length > 0
      expect(CON_CONTROL.test(Buffer.from([b]).toString('latin1'))).toBe(marcado)
    }
  })
  it('deja pasar tabulación, saltos de línea y retorno de carro', () => {
    expect(controlesEn(Buffer.from('a\tb\r\nc\n'))).toEqual([])
  })
  it('marca el backspace con su línea y su código, sin el contenido', () => {
    const hallazgos = controlesEn(Buffer.from('uno\ndos\n/^x\x08/i\n'))
    expect(hallazgos).toEqual(['línea 3: byte 0x08'])
  })
  it('marca también NUL, escape y DEL', () => {
    expect(controlesEn(Buffer.from('\x00\x1b\x7f'))).toHaveLength(3)
  })
  it('las tildes y la eñe (UTF-8) no son control', () => {
    expect(controlesEn(Buffer.from('Diagnóstico · ñandú · ¿qué?', 'utf8'))).toEqual([])
  })
})

describe('el repo no tiene caracteres de control', () => {
  it('ningún .ts, .tsx, .sql, .md, .css o .json tiene un byte de control', () => {
    const hallazgos: string[] = []
    for (const archivo of archivos()) {
      let bytes: Buffer
      try {
        bytes = readFileSync(archivo)
      } catch {
        continue // borrado en el árbol de trabajo
      }
      // LS42: casi ningún archivo tiene uno; una regex sobre el texto descarta rápido (latin1: un carácter por byte),
      // y solo el que sí lo tiene pasa por el recorrido byte a byte que da la línea.
      if (!CON_CONTROL.test(bytes.toString('latin1'))) continue
      for (const h of controlesEn(bytes)) hallazgos.push(`${archivo}: ${h}`)
    }
    expect(hallazgos).toEqual([])
  })
})
