import { readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { leerFuente, veredictos } from './lib/fuente'

/**
 * LS362 · Lo que ve la gente lleva coma decimal y punto de miles (es-AR), igual en el servidor y en el navegador:
 * se formatea con `formatearNumero` (lib/numeros), `formatearUsd`/`formatearPesos` o `toLocaleString('es-AR', …)`.
 * Nunca `toFixed` (punto decimal), `toLocaleString()` sin idioma (toma el del servidor, en-US) ni
 * `Intl.NumberFormat` sin 'es-AR'. Lo que va a Moodle (GIFT/XML pide punto) o se guarda como número queda afuera.
 */
const RAIZ = path.resolve(__dirname, '..')
/** CK4 · Un archivo que ya pasó (mismo tamaño y fecha, misma regla) no se vuelve a abrir. */
const yaBien = veredictos('numeros-ar', __filename)

/** Revisados a mano: son números que se guardan o van a Moodle, o enteros (`toFixed(0)`), no texto con decimales. */
const TOFIXED_REVISADOS = [
  'lib/moodle-export.ts',
  'lib/moodle-xml.ts',
  'lib/answer-grading.ts', // nota que se guarda (Number(...toFixed(2)))
  'lib/cuenta-de-respuestas.ts', // la misma nota: EQF2 la separó de answer-grading
  'lib/store.ts', // promedio que se guarda
  'components/quiz-overlay.tsx', // nota que se guarda
  'app/admin/ai-usage/page.tsx', // `toFixed(0)`: un entero
]

function archivos(dir: string, salida: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n === '.next') continue
    const p = path.join(dir, n)
    if (statSync(p).isDirectory()) archivos(p, salida)
    else if (/\.tsx?$/.test(n) && !/\.test\./.test(n)) salida.push(p)
  }
  return salida
}

function malFormateados(codigo: string, rel: string): string[] {
  const malos: string[] = []
  for (const linea of codigo.split('\n')) {
    if (/^\s*(\/\/|\*|\/\*)/.test(linea)) continue
    if (/\.toFixed\(/.test(linea) && !TOFIXED_REVISADOS.includes(rel) && !rel.startsWith('lib/qa/')) malos.push(linea.trim())
    else if (/currency: 'ARS'/.test(linea) && rel !== 'lib/formato-de-numero.ts') malos.push(linea.trim())
    else if (/\.toLocaleString\(\s*(\)|undefined)/.test(linea)) malos.push(linea.trim())
    else if (/Intl\.NumberFormat\(\s*(\)|undefined|['"](?!es-AR))/.test(linea)) malos.push(linea.trim())
  }
  return malos
}

describe('números en formato argentino (LS362)', () => {
  it('ninguna pantalla, mail o informe formatea números con punto decimal ni con el idioma del servidor', () => {
    const culpables: string[] = []
    for (const dir of ['app', 'components', 'lib', 'hooks']) {
      for (const f of archivos(path.join(RAIZ, dir))) {
        const rel = path.relative(RAIZ, f).replace(/\\/g, '/')
        const firma = yaBien.medir(rel) // antes de leer
        if (yaBien.pasoYa(rel, firma)) continue
        const malos = malFormateados(leerFuente(f), rel)
        for (const l of malos) culpables.push(`${rel}: ${l.slice(0, 110)}`)
        if (malos.length === 0) yaBien.anotar(rel, firma)
      }
    }
    expect(culpables).toEqual([])
  })

  it('el chequeo detecta lo malo y deja pasar lo bueno', () => {
    expect(malFormateados('const t = nota.toFixed(1)', 'lib/x.ts')).toHaveLength(1)
    expect(malFormateados('const t = nota.toFixed(1)', 'lib/moodle-export.ts')).toHaveLength(0)
    expect(malFormateados('v.toLocaleString()', 'lib/x.ts')).toHaveLength(1)
    expect(malFormateados("new Intl.NumberFormat('en-US')", 'lib/x.ts')).toHaveLength(1)
    expect(malFormateados("v.toLocaleString('es-AR', { maximumFractionDigits: 0 })", 'lib/x.ts')).toHaveLength(0)
    expect(malFormateados("new Intl.NumberFormat('es-AR', {})", 'lib/x.ts')).toHaveLength(0)
    expect(malFormateados("{ style: 'currency', currency: 'ARS' }", 'app/admin/salud/page.tsx')).toHaveLength(1)
    expect(malFormateados("{ style: 'currency', currency: 'ARS' }", 'lib/formato-de-numero.ts')).toHaveLength(0)
  })
})
