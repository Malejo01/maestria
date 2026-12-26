import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { veredictos } from './lib/fuente'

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

/**
 * LS77 · Un archivo que otro proceso está escribiendo en este instante (un agente, un editor, el dev server) puede
 * leerse con ceros a medio llenar en Windows. Un hallazgo solo cuenta si se repite al volver a leer: lo que ya no está
 * (o ya quedó limpio) no era del repo. `leer` y `esperar` se inyectan para probarlo sin tocar el disco.
 */
export async function hallazgosConfirmados(
  archivo: string,
  leer: (archivo: string) => Uint8Array | null,
  esperar: () => Promise<void> = () => new Promise((r) => setTimeout(r, 150)),
): Promise<string[]> {
  const primero = leer(archivo)
  if (!primero) return []
  const encontrados = controlesEn(primero)
  if (encontrados.length === 0) return []
  await esperar()
  const segundo = leer(archivo)
  if (!segundo) return []
  return controlesEn(segundo).map((h) => `${archivo}: ${h}`)
}

describe('el detector de caracteres de control', () => {
  it('LS77: un archivo que cambia entre dos lecturas (se estaba escribiendo) no cuenta', async () => {
    const lecturas = [Buffer.from('a\x00\x00b'), Buffer.from('ab')]
    expect(await hallazgosConfirmados('x.json', () => lecturas.shift() ?? null, async () => {})).toEqual([])
  })
  it('LS77: uno que sigue igual se informa con archivo, línea y byte', async () => {
    expect(await hallazgosConfirmados('x.ts', () => Buffer.from('a\n\x08'), async () => {})).toEqual(['x.ts: línea 2: byte 0x08'])
  })
  it('LS77: uno que desaparece entre las dos lecturas no cuenta', async () => {
    const lecturas: (Buffer | null)[] = [Buffer.from('\x00'), null]
    expect(await hallazgosConfirmados('x.md', () => lecturas.shift() ?? null, async () => {})).toEqual([])
  })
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

// (se abre fuera del `it` para que el guardado quede enganchado al archivo de test)
const yaLimpios = veredictos('sin-control', __filename)

// EQB5.1b · Recorren el repo entero: con la máquina cargada el global de 15 s no alcanza.
const TIEMPO = 120_000

describe('el repo no tiene caracteres de control', () => {
  it('ningún .ts, .tsx, .sql, .md, .css o .json tiene un byte de control', async () => {
    const sospechosos: string[] = []
    // LS242: abrir miles de archivos es lo lento. Uno que ya pasó, con el mismo tamaño y la misma fecha, no se vuelve a abrir.
    const limpiosAhora: [string, ReturnType<typeof yaLimpios.medir>][] = []
    for (const archivo of archivos()) {
      const firma = yaLimpios.medir(archivo) // antes de leer: si el archivo cambia mientras tanto, no queda anotado como limpio
      if (yaLimpios.pasoYa(archivo, firma)) continue
      let bytes: Buffer
      try {
        bytes = readFileSync(archivo)
      } catch {
        continue // borrado en el árbol de trabajo
      }
      // LS42: casi ningún archivo tiene uno; una regex sobre el texto descarta rápido (latin1: un carácter por byte),
      // y solo el que sí lo tiene pasa por el recorrido byte a byte que da la línea.
      if (CON_CONTROL.test(bytes.toString('latin1'))) sospechosos.push(archivo)
      else limpiosAhora.push([archivo, firma])
    }
    for (const [archivo, firma] of limpiosAhora) yaLimpios.anotar(archivo, firma)
    // LS77: los sospechosos se leen de nuevo; solo cuenta el que sigue igual.
    const leer = (archivo: string) => {
      try {
        return readFileSync(archivo)
      } catch {
        return null
      }
    }
    const hallazgos: string[] = []
    for (const archivo of sospechosos) hallazgos.push(...(await hallazgosConfirmados(archivo, leer)))
    expect(hallazgos).toEqual([])
  }, TIEMPO)
})
