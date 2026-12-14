import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Ninguna clave real en archivos versionados: las de Neon (napi_), las
// contraseñas de Postgres de Neon (npg_), Anthropic (sk-ant-), Google (AIza)
// y Resend (re_). Las claves viven en .env*.local, en Vercel o en variables
// del sistema (NEON_API_KEY para .mcp.json).
const PATRONES: Array<[string, RegExp]> = [
  ['Neon API', /napi_[a-z0-9]{20,}/],
  ['contraseña de Neon', /npg_[A-Za-z0-9]{4,}/],
  ['Anthropic', /sk-ant-[A-Za-z0-9_-]{16,}/],
  ['Google', /AIza[0-9A-Za-z_-]{30,}/],
  ['Resend', /\bre_[A-Za-z0-9]{6,}_[A-Za-z0-9]{12,}/],
  ['connection string con contraseña', /postgres(?:ql)?:\/\/[^:/@\s'"]+:(?!clave-ficticia@|p@|pass@|password@|secreto@)[^@\s'"]{8,}@[^\s'"]*neon\.tech/],
]

const TODOS = PATRONES.map(([, p]) => `(?:${p.source})`).join('|')

/**
 * LS120 · Antes se leían como texto los ~2.300 archivos versionados (106 MB, el 87 % videos .webm) y tardaba 3 a 5 s en una
 * máquina libre, más de 30 con agentes y servidor de desarrollo al lado. `git grep -I -P` hace la misma búsqueda (los mismos
 * patrones, sobre los mismos archivos versionados, salteando los binarios) en ~0,3 s. Devuelve los archivos con algún hallazgo,
 * o `null` si esta versión de git no tiene `-P` (entonces se cae al recorrido de siempre).
 */
function archivosConHallazgos(cwd?: string, args: string[] = []): string[] | null {
  try {
    const salida = execFileSync('git', ['grep', ...args, '-I', '-l', '-z', '-P', '-e', TODOS], { encoding: 'utf8', cwd, maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] })
    return salida.split('\0').filter(Boolean)
  } catch (error) {
    if ((error as { status?: number }).status === 1) return [] // git grep: 1 = ninguna coincidencia
    return null
  }
}

/** El recorrido de siempre (lento: lee cada archivo), solo para git sin `-P`. */
function archivosVersionados(): string[] {
  return execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
    .split('\0')
    .filter((f) => f && !/\.(png|jpe?g|gif|webp|ico|pdf|woff2?|ttf|zip|webm|mp4|mov|mp3|wav)$/i.test(f))
}

function hallazgosEn(archivos: string[]): string[] {
  const hallazgos: string[] = []
  for (const archivo of archivos) {
    let texto: string
    try {
      texto = readFileSync(archivo, 'utf8')
    } catch {
      continue // borrado en el árbol de trabajo
    }
    for (const [nombre, patron] of PATRONES) {
      if (patron.test(texto)) hallazgos.push(`${archivo}: ${nombre}`)
    }
  }
  return hallazgos
}

describe('el repo no tiene secretos', () => {
  it('ningún archivo versionado tiene una clave o una contraseña real', () => {
    const rapido = archivosConHallazgos()
    // Con `git grep` solo se leen los archivos con hallazgos (para decir qué patrón); sin él, todos.
    const hallazgos = hallazgosEn(rapido ?? archivosVersionados())
    // Solo el archivo y el tipo: el valor nunca se imprime.
    expect(hallazgos).toEqual([])
    // Plazo propio (LS106): `git grep` tarda ~0,3 s; el recorrido de respaldo (git sin `-P`) puede pasar los 5 s por defecto con la máquina cargada.
  }, 30_000)

  it('el buscador rápido detecta de verdad cada tipo de clave (no pasa en silencio)', () => {
    // Muestras armadas por partes: este archivo no tiene ninguna clave completa, o se marcaría a sí mismo.
    const muestras: Array<[string, string]> = [
      ['Neon API', 'napi_' + 'a1b2c3d4e5'.repeat(3)],
      ['contraseña de Neon', 'npg_' + 'AbCd1234'],
      ['Anthropic', 'sk-ant-' + 'abcdEFGH_1234-ijkl'],
      ['Google', 'AIza' + 'SyA1B2C3D4E5F6G7H8I9J0K1L2M3N4O5P'],
      ['Resend', 're_' + 'abcDEF12_' + 'ghiJKL345678'],
      ['connection string con contraseña', 'postgresql://usuario:' + 'Contrasena123' + '@ep-ejemplo.neon.tech/db'],
    ]
    const dir = mkdtempSync(join(tmpdir(), 'sin-secretos-'))
    try {
      for (const [nombre, muestra] of muestras) {
        const archivo = join(dir, 'muestra.txt')
        writeFileSync(archivo, `valor: ${muestra}\n`)
        const patron = PATRONES.find(([n]) => n === nombre)![1]
        expect(patron.test(muestra), `la muestra de «${nombre}» coincide con su patrón`).toBe(true)
        const encontrados = archivosConHallazgos(dir, ['--no-index'])
        if (encontrados === null) return // git sin `-P`: el recorrido de respaldo cubre todo
        expect(encontrados, `git grep detecta «${nombre}»`).toEqual(['muestra.txt'])
      }
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
