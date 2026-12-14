/**
 * LS341 · El `endpoint` que va a Sentry en cada app/**\/route.ts es la ruta real del archivo (segmentos dinámicos como `[id]`).
 * Una copia de otra ruta o una ruta renombrada deja el tag mintiendo y las fallas se agrupan mal.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = path.resolve(__dirname, '..')
const APP = path.join(RAIZ, 'app')

function rutas(dir: string): string[] {
  const salida: string[] = []
  for (const nombre of readdirSync(dir)) {
    const ruta = path.join(dir, nombre)
    if (statSync(ruta).isDirectory()) salida.push(...rutas(ruta))
    else if (nombre === 'route.ts') salida.push(ruta)
  }
  return salida
}

function rutaDelArchivo(archivo: string): string {
  const segmentos = path.relative(APP, path.dirname(archivo)).split(path.sep).filter((s) => !/^\(.*\)$/.test(s))
  return '/' + segmentos.join('/')
}

function archivosDe(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const r = path.join(dir, n)
    if (statSync(r).isDirectory()) return archivosDe(r)
    return /\.ts$/.test(n) && !/\.test\.ts$/.test(n) ? [r] : []
  })
}

const ARCHIVOS = rutas(APP)

describe('LS341 · endpoint de Sentry = ruta del archivo', () => {
  it('hay rutas que revisar', () => expect(ARCHIVOS.length).toBeGreaterThan(50))

  it('ningún route.ts declara un endpoint que no sea el suyo', () => {
    const malos: string[] = []
    for (const archivo of ARCHIVOS) {
      const real = rutaDelArchivo(archivo)
      const texto = readFileSync(archivo, 'utf8')
      for (const m of texto.matchAll(/endpoint:\s*(['"`])([^'"`]*)\1/g)) {
        if (m[2] !== real) malos.push(`${path.relative(RAIZ, archivo).split(path.sep).join('/')}: "${m[2]}" debería ser "${real}"`)
      }
    }
    expect(malos).toEqual([])
  })

  it('un endpoint con forma de ruta, escrito en lib/, es una ruta que existe', () => {
    const existentes = new Set(ARCHIVOS.map(rutaDelArchivo))
    const malos: string[] = []
    for (const archivo of archivosDe(path.join(RAIZ, 'lib'))) {
      for (const m of readFileSync(archivo, 'utf8').matchAll(/endpoint:\s*(['"`])(\/[^'"`]*)\1/g)) {
        if (!existentes.has(m[2])) malos.push(`${path.relative(RAIZ, archivo).split(path.sep).join('/')}: "${m[2]}" no es una ruta`)
      }
    }
    expect(malos).toEqual([])
  })

  it('ningún route.ts arma el endpoint con una variable', () => {
    const sueltos = ARCHIVOS.filter((a) => /endpoint:\s*(?!['"`])\w/.test(readFileSync(a, 'utf8'))).map((a) => path.relative(RAIZ, a))
    expect(sueltos).toEqual([])
  })
})
