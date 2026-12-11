import { mkdtempSync, rmSync, writeFileSync, utimesSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'

/** LS242 · el caché de lectura nunca devuelve un texto viejo: si el archivo cambió, se lee de nuevo. */
const carpeta = mkdtempSync(join(__dirname, '.tmp-ls242-'))
afterAll(() => rmSync(carpeta, { recursive: true, force: true }))

describe('leerFuente', () => {
  it('lee lo mismo que el archivo y vuelve a leer cuando cambia (de tamaño o de fecha)', () => {
    const f = join(carpeta, 'a.ts')
    writeFileSync(f, 'uno')
    expect(leerFuente(f)).toBe('uno')
    expect(leerFuente(f)).toBe('uno')
    writeFileSync(f, 'dos y más')
    expect(leerFuente(f)).toBe('dos y más')
    writeFileSync(f, 'tres!!!!!!') // mismo tamaño que el anterior: cambia la fecha
    utimesSync(f, new Date(), new Date(Date.now() + 5000))
    expect(leerFuente(f)).toBe('tres!!!!!!')
  })

  it('un archivo que no existe lanza, como readFileSync', () => {
    expect(() => leerFuente(join(carpeta, 'no-esta.ts'))).toThrow(/ENOENT/)
  })
})
