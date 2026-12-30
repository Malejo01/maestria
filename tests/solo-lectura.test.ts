import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/** L62-4 · `prenderSoloLectura()` no se apaga: en el servidor dejaría la base sin poder escribir. Es solo para scripts/. */
const RAIZ = path.resolve(__dirname, '..')
const AFUERA = new Set(['node_modules', '.next', '.claude', '.git', 'scripts', 'tests', 'e2e', 'public', 'docs', 'design-reference', 'qa-fixtures'])
// La palabra, venga como venga: import, import(), `db.…` o reexportación.
const NOMBRA = /\bprenderSoloLectura\b/

function fuentes(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const ruta = path.join(dir, e.name)
    if (e.isDirectory()) return AFUERA.has(e.name) ? [] : fuentes(ruta)
    return /\.(ts|tsx|mts|cts|mjs|cjs|js|jsx)$/.test(e.name) && !/\.(test|spec)\./.test(e.name) ? [ruta] : []
  })
}

describe('prenderSoloLectura', () => {
  it('no la nombra nada fuera de scripts/', () => {
    const archivos = fuentes(RAIZ).map((r) => path.relative(RAIZ, r).replaceAll('\\', '/'))
    expect(archivos.length).toBeGreaterThan(200)
    // lib/db.ts es donde se define.
    expect(archivos.filter((a) => a !== 'lib/db.ts' && NOMBRA.test(readFileSync(path.join(RAIZ, a), 'utf8')))).toEqual([])
  })
  it.each([
    ['import con llaves', "import { prenderSoloLectura, sql } from '@/lib/db'"],
    ['import relativo', "import { prenderSoloLectura } from '../../lib/db'"],
    ['import dinámico', "const { prenderSoloLectura } = await import('@/lib/db')"],
    ['import de todo', "import * as db from '@/lib/db'\ndb.prenderSoloLectura()"],
    ['reexportación', "export { prenderSoloLectura } from './db'"],
  ])('la búsqueda ve: %s', (_, codigo) => {
    expect(NOMBRA.test(codigo)).toBe(true)
  })
})
