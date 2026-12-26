import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { veredictos } from './lib/fuente'

/**
 * LS252 · Todo archivo de texto del repo es UTF-8 válido y no empieza con BOM.
 *
 * Un comentario guardado en cp1252 («así» con la í como el byte suelto 0xED) rompió el build de Turbopack con «invalid utf-8
 * sequence» y ninguna guardia lo vio: `sin-caracteres-de-control` mira bytes de control, y un 0xED no lo es. Acá se decodifica cada
 * archivo como UTF-8 estricto, y el mensaje dice archivo, línea y byte del primero que no lo es.
 *
 * Mira lo versionado y lo nuevo sin versionar que no esté ignorado (para atraparlo antes del commit). Lee los BYTES directo (no
 * `leerFuente`: necesita los bytes, no el texto) y, como `sin-caracteres-de-control`, no vuelve a abrir uno que ya pasó.
 */
const EXTENSIONES = /\.(ts|tsx|js|mjs|css|md|json|sql|sh|yml|mdx|yaml|html|cjs|mts|cts|txt|toml)$/i
/** No se miran: capturas y reportes generados, no fuente. */
const EXCLUIDOS = /^docs\/capturas\//
/**
 * Archivos que hoy traen BOM (anteriores a esta guardia; el compilador los acepta). Solo se achica: si a uno se le saca el BOM,
 * el test de abajo falla hasta sacarlo de esta lista. Los archivos nuevos no pueden tenerlo.
 */
const CON_BOM_PERMITIDO: string[] = [
  'app/api/quiz/attempt/[id]/route.ts',
  'app/api/teacher/programs/[id]/route.ts',
  'app/api/teacher/programs/route.ts',
  'app/api/teacher/quizzes/[id]/route.ts',
  'app/api/teacher/quizzes/route.ts',
  'lib/question-dedup.ts',
]

const decodificador = () => new TextDecoder('utf-8', { fatal: true })

/**
 * Dónde está el primer byte que no es UTF-8 válido, o `null` si todo lo es. Puro, para probarlo.
 * Rechaza lo mismo que un decodificador estricto: continuaciones sueltas, secuencias cortadas, sobrelargas, sustitutos y > U+10FFFF.
 */
export function primerByteInvalido(
  bytes: Uint8Array,
  decodificar: (b: Uint8Array) => unknown = (b) => decodificador().decode(b),
): { linea: number; byte: number; sinUbicar?: true } | null {
  try {
    decodificar(bytes)
    return null
  } catch {
    // sigue: se busca cuál es, para decirlo
  }
  // Si el decodificador lo rechazó, es un hallazgo aunque el recorrido no encuentre el byte (nunca un verde por no ubicarlo).
  return ubicarByteInvalido(bytes) ?? { linea: 1, byte: bytes[0] ?? 0, sinUbicar: true }
}

function ubicarByteInvalido(bytes: Uint8Array): { linea: number; byte: number } | null {
  let linea = 1
  let i = 0
  while (i < bytes.length) {
    const b = bytes[i]
    if (b === 0x0a) linea += 1
    let largo = 0
    let minimo = 0
    if (b < 0x80) {
      largo = 1
    } else if (b >= 0xc2 && b <= 0xdf) {
      largo = 2
      minimo = 0x80
    } else if (b >= 0xe0 && b <= 0xef) {
      largo = 3
      minimo = 0x800
    } else if (b >= 0xf0 && b <= 0xf4) {
      largo = 4
      minimo = 0x10000
    } else {
      return { linea, byte: b }
    }
    if (i + largo > bytes.length) return { linea, byte: b }
    let punto = largo === 1 ? b : b & (0xff >> (largo + 1))
    for (let k = 1; k < largo; k++) {
      const c = bytes[i + k]
      if ((c & 0xc0) !== 0x80) return { linea, byte: b }
      punto = (punto << 6) | (c & 0x3f)
    }
    if (largo > 1 && (punto < minimo || punto > 0x10ffff || (punto >= 0xd800 && punto <= 0xdfff))) return { linea, byte: b }
    i += largo
  }
  return null
}

/** Los problemas de un archivo, ya redactados; vacío si está bien. */
export function problemasDe(archivo: string, bytes: Uint8Array): string[] {
  const salida: string[] = []
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf && !CON_BOM_PERMITIDO.includes(archivo)) salida.push(`${archivo}: empieza con BOM`)
  const malo = primerByteInvalido(bytes)
  if (malo?.sinUbicar) salida.push(`${archivo}: no es UTF-8 válido (no se pudo ubicar el byte)`)
  else if (malo) salida.push(`${archivo}: línea ${malo.linea}: byte 0x${malo.byte.toString(16).padStart(2, '0')} no es UTF-8 válido (¿se guardó en cp1252?)`)
  return salida
}

function archivos(): string[] {
  return execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
    .split('\0')
    .filter((f) => f && EXTENSIONES.test(f) && !EXCLUIDOS.test(f))
}

// Se abre fuera del `it` para que el guardado quede enganchado a este archivo de test.
const yaBien = veredictos('utf8', __filename)

describe('el detector de UTF-8 inválido', () => {
  it('encuentra un 0xED suelto («así» en cp1252) con su línea', () => {
    expect(primerByteInvalido(Buffer.from('uno\ndos as\xed mismo\n', 'latin1'))).toEqual({ linea: 2, byte: 0xed })
  })
  it('deja pasar tildes, eñes, emojis y la raya', () => {
    expect(primerByteInvalido(Buffer.from('Diagnóstico · ñandú — ¿qué? 😀', 'utf8'))).toBeNull()
  })
  it('rechaza secuencias cortadas, sobrelargas, sustitutos y fuera de rango', () => {
    for (const malo of [[0xc3], [0xc0, 0x80], [0xe0, 0x80, 0x80], [0xed, 0xa0, 0x80], [0xf4, 0x90, 0x80, 0x80], [0x80], [0xff]]) {
      expect(primerByteInvalido(Uint8Array.from(malo)), malo.join(',')).not.toBeNull()
    }
  })
  it('coincide con el decodificador estricto de Node en todos los pares de bytes', () => {
    for (let a = 0; a < 256; a++) {
      for (let b = 0; b < 256; b += 5) {
        const bytes = Uint8Array.from([a, b, 0x41])
        let valido = true
        try {
          decodificador().decode(bytes)
        } catch {
          valido = false
        }
        expect(primerByteInvalido(bytes) === null, `${a},${b}`).toBe(valido)
      }
    }
  })
  it('si el decodificador lo rechaza pero no se ubica el byte, igual es un hallazgo (nunca un falso verde)', () => {
    const valido = Buffer.from('todo bien\n', 'utf8')
    const forzado = primerByteInvalido(valido, () => {
      throw new TypeError('rechazado')
    })
    expect(forzado).toMatchObject({ sinUbicar: true })
    expect(problemasDe('x.ts', valido)).toEqual([])
  })
  it('marca el BOM, salvo en la lista de permitidos', () => {
    expect(problemasDe('x.ts', Buffer.from([0xef, 0xbb, 0xbf, 0x61]))).toEqual(['x.ts: empieza con BOM'])
    expect(problemasDe(CON_BOM_PERMITIDO[0], Buffer.from([0xef, 0xbb, 0xbf, 0x61]))).toEqual([])
  })
  it('la lista de BOM permitidos no tiene entradas viejas (si a uno se le sacó el BOM, sale de la lista)', () => {
    const sinBom = CON_BOM_PERMITIDO.filter((f) => {
      const b = readFileSync(f)
      return !(b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf)
    })
    expect(sinBom).toEqual([])
  })
  it('la lista de BOM permitidos solo se achica', () => {
    // Son los 6 de antes de esta guardia. Agregar uno nuevo acá es esconder el problema: se saca el BOM del archivo.
    expect(CON_BOM_PERMITIDO.length).toBeLessThanOrEqual(6)
  })
  describe('sobre un archivo de verdad', () => {
    const carpeta = mkdtempSync(join(tmpdir(), 'ls252-'))
    afterAll(() => rmSync(carpeta, { recursive: true, force: true }))
    it('un archivo temporal con un 0xED suelto se marca con su nombre y su línea', () => {
      const f = join(carpeta, 'ai-guard.ts')
      writeFileSync(f, Buffer.concat([Buffer.from('// ok\n// as'), Buffer.from([0xed]), Buffer.from(' mismo\n')]))
      expect(problemasDe('lib/ai-guard.ts', readFileSync(f))).toEqual(['lib/ai-guard.ts: línea 2: byte 0xed no es UTF-8 válido (¿se guardó en cp1252?)'])
    })
  })
})

// EQB5.1b · Recorren el repo entero: con la máquina cargada el global de 15 s no alcanza.
const TIEMPO = 120_000

describe('el repo es UTF-8', () => {
  it('ningún .ts, .tsx, .js, .mjs, .css, .md, .json, .sql, .sh o .yml tiene bytes inválidos ni BOM', () => {
    const hallazgos: string[] = []
    const buenos: [string, ReturnType<typeof yaBien.medir>][] = []
    for (const archivo of archivos()) {
      const firma = yaBien.medir(archivo) // antes de leer
      if (yaBien.pasoYa(archivo, firma)) continue
      let bytes: Buffer
      try {
        bytes = readFileSync(archivo)
      } catch {
        continue // borrado en el árbol de trabajo
      }
      const problemas = problemasDe(archivo, bytes)
      if (problemas.length) hallazgos.push(...problemas)
      else buenos.push([archivo, firma])
    }
    for (const [archivo, firma] of buenos) yaBien.anotar(archivo, firma)
    expect(hallazgos).toEqual([])
  }, TIEMPO)
})
