import { mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'

/** Caché de disco propio de este test: así no compite con las demás guardias que escriben el de verdad (se fija antes de cargar `./lib/fuente`). */
const cacheDir = vi.hoisted(() => {
  const { mkdtempSync } = require('node:fs') as typeof import('node:fs')
  const { tmpdir } = require('node:os') as typeof import('node:os')
  const { join } = require('node:path') as typeof import('node:path')
  const dir = mkdtempSync(join(tmpdir(), 'ls242-cache-'))
  process.env.GUARDIAS_CACHE_DIR = dir
  return dir
})
import { guardarCaches, leerFuente, veredictos } from './lib/fuente'

/** Cuenta cuántas veces se abre cada archivo con `readFileSync` (ver la prueba del caché de disco). */
const lecturas = vi.hoisted(() => ({ rutas: [] as string[] }))
vi.mock('node:fs', async (original) => {
  const fs = await original<typeof import('node:fs')>()
  return {
    ...fs,
    readFileSync: ((ruta: string, ...resto: unknown[]) => {
      lecturas.rutas.push(String(ruta))
      return (fs.readFileSync as (...a: unknown[]) => unknown)(ruta, ...resto)
    }) as typeof fs.readFileSync,
  }
})

/** LS242 · el caché de lectura nunca devuelve un texto viejo: si el archivo cambió, se lee de nuevo. */
// En la carpeta temporal del sistema, no en el repo: lo que quedara de basura lo escanearían las demás guardias.
const carpeta = mkdtempSync(join(tmpdir(), 'ls242-'))
afterAll(() => {
  rmSync(carpeta, { recursive: true, force: true })
  rmSync(cacheDir, { recursive: true, force: true })
})
const abiertas = (f: string) => lecturas.rutas.filter((r) => r === f).length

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

  it('el caché de disco persiste: sin la memoria del módulo, la segunda lectura no abre el archivo', async () => {
    const f = join(carpeta, 'persistente.ts')
    writeFileSync(f, 'contenido persistente')
    expect(leerFuente(f)).toBe('contenido persistente')
    expect(abiertas(f)).toBe(1)
    guardarCaches()

    vi.resetModules()
    const otra = await import('./lib/fuente')
    expect(otra.leerFuente(f)).toBe('contenido persistente')
    expect(abiertas(f)).toBe(1) // salió del disco de caché, no del archivo
  })
})

describe('veredictos', () => {
  const archivoDe = (nombre: string, contenido: string) => {
    const f = join(carpeta, nombre)
    writeFileSync(f, contenido)
    return f
  }

  const anotarAhora = (nombre: string, regla: string, f: string) => {
    const v = veredictos(nombre, regla)
    v.anotar(f, v.medir(f))
  }

  it('anotar → pasoYa true → cambiar el archivo → false', () => {
    const regla = archivoDe('regla-1.test.ts', 'const REGLA = /a/')
    const f = archivoDe('b.ts', 'uno')
    const v = veredictos('prueba-archivo', regla)
    expect(v.pasoYa(f)).toBe(false)
    v.anotar(f, v.medir(f))
    expect(v.pasoYa(f)).toBe(true)
    writeFileSync(f, 'dos!')
    expect(v.pasoYa(f)).toBe(false)
  })

  it('cambiar la regla invalida los veredictos viejos', () => {
    const regla = archivoDe('regla-2.test.ts', 'const REGLA = /a/')
    const f = archivoDe('c.ts', 'uno')
    anotarAhora('prueba-regla', regla, f)
    expect(veredictos('prueba-regla', regla).pasoYa(f)).toBe(true)
    writeFileSync(regla, 'const REGLA = /b/')
    expect(veredictos('prueba-regla', regla).pasoYa(f)).toBe(false)
    anotarAhora('prueba-regla', regla, f)
    expect(veredictos('prueba-regla', regla).pasoYa(f)).toBe(true)
  })

  it('los veredictos también persisten en disco', async () => {
    const regla = archivoDe('regla-3.test.ts', 'const REGLA = /a/')
    const f = archivoDe('d.ts', 'uno')
    anotarAhora('prueba-disco', regla, f)
    guardarCaches()
    vi.resetModules()
    const otra = await import('./lib/fuente')
    expect(otra.veredictos('prueba-disco', regla).pasoYa(f)).toBe(true)
  })

  it('si el archivo cambia entre medir y anotar, el veredicto queda atado a la versión que no se miró', () => {
    const regla = archivoDe('regla-4.test.ts', 'const REGLA = /a/')
    const f = archivoDe('e.ts', 'bien')
    const v = veredictos('prueba-carrera', regla)
    const firma = v.medir(f) // se mide antes de leer
    writeFileSync(f, 'cambiado por otro proceso después de leer') // cambia mientras se revisaba
    v.anotar(f, firma)
    expect(v.pasoYa(f)).toBe(false)
  })
})
