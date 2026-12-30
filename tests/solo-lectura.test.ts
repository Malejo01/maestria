import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/** L62-4 · `soloLectura()` no se apaga: en el servidor dejaría la base sin poder escribir. Es solo para scripts/. */
const RAIZ = path.resolve(__dirname, '..')
const AFUERA = new Set(['node_modules', '.next', '.claude', '.git', 'scripts', 'tests', 'e2e', 'public', 'docs', 'design-reference', 'qa-fixtures'])
const IMPORTA = /import[^'"]*\bsoloLectura\b[^'"]*from\s*['"][^'"]*\bdb['"]/

function fuentes(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const ruta = path.join(dir, e.name)
    if (e.isDirectory()) return AFUERA.has(e.name) ? [] : fuentes(ruta)
    return /\.(ts|tsx|mjs|js)$/.test(e.name) && !/\.(test|spec)\./.test(e.name) ? [ruta] : []
  })
}

describe('soloLectura', () => {
  it('no la usa nada fuera de scripts/', () => {
    const archivos = fuentes(RAIZ).map((r) => path.relative(RAIZ, r).replaceAll('\\', '/'))
    expect(archivos.length).toBeGreaterThan(200)
    // lib/db.ts es donde se define.
    expect(archivos.filter((a) => a !== 'lib/db.ts' && IMPORTA.test(readFileSync(path.join(RAIZ, a), 'utf8')))).toEqual([])
  })
  it('la búsqueda ve el import', () => {
    expect(IMPORTA.test("import { soloLectura, sql } from '@/lib/db'")).toBe(true)
    expect(IMPORTA.test("import { soloLectura } from '../../lib/db'")).toBe(true)
    expect(IMPORTA.test('function soloLectura(almacen) {}')).toBe(false)
  })
})
