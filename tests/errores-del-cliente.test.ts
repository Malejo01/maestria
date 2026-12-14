/**
 * LS421 · Lo que el navegador le muestra a la persona cuando algo falla no es el mensaje crudo de JavaScript («Failed to fetch»,
 * «NetworkError», «Unexpected token <», «TypeError…») ni «HTTP 500»: pasa por `textoDelError` (lib/mensaje-de-error.ts), que deja el
 * texto del servidor si es para personas, dice «No pudimos conectarnos…» si es de red, y si no, el genérico de `lib/textos.ts`.
 *
 * Esta guardia lee el código del cliente (`app/` sin `api/` ni `admin/`, `components/`, `hooks/` y los helpers de `lib/` que hablan con
 * el servidor) y falla con:
 *   1. `err.message`, `error.message`, `causa.message` o `String(err)` usados como texto (no en comentarios);
 *   2. `HTTP ${…}` fuera de un `throw new Error(…)` (adentro del `throw` está bien: el `catch` lo pasa por `textoDelError`).
 * Excepciones, con motivo, en `EXCEPCIONES`.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { textoDelError } from '@/lib/mensaje-de-error'
import { ERRORES } from '@/lib/textos'

const RAIZ = join(__dirname, '..')

/** archivo → por qué puede leer `.message`. */
const EXCEPCIONES: Record<string, string> = {
  'components/explanation-modal.tsx': 'el mensaje del corte de IA lo escribe el servidor (aiCutoffMessage), en castellano y para la persona',
}

function fuentes(dir: string): string[] {
  return readdirSync(join(RAIZ, dir)).flatMap((n) => {
    const r = `${dir}/${n}`
    if (statSync(join(RAIZ, r)).isDirectory()) return n === 'api' || n === 'admin' || n === 'ui' ? [] : fuentes(r)
    return /\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n) ? [r] : []
  })
}

const ARCHIVOS = [...fuentes('app'), ...fuentes('components'), ...fuentes('hooks'), 'lib/pedir-json.ts', 'lib/guardar-preguntas.ts']

const sinComentarios = (fuente: string) =>
  fuente
    .split('\n')
    .map((l) => (/^\s*(\/\/|\*|\/\*)|console\.(error|warn|log)/.test(l) ? '' : l.replace(/\/\/.*$/, '')))

describe('LS421 · errores del cliente', () => {
  it('ningún texto de error sale de err.message ni de String(err)', () => {
    const malos: string[] = []
    for (const ruta of ARCHIVOS) {
      if (EXCEPCIONES[ruta]) continue
      sinComentarios(readFileSync(join(RAIZ, ruta), 'utf8')).forEach((l, i) => {
        if (/\b(err|error|causa|e|cause)\??\.message\b|String\((err|error|causa|e)\)/.test(l)) malos.push(`${ruta}:${i + 1} ${l.trim()}`)
      })
    }
    expect(malos, 'usá textoDelError(causa, alternativa) de lib/mensaje-de-error.ts').toEqual([])
  })

  it('«HTTP 500» no se muestra: solo vive dentro de un throw, que el catch pasa por textoDelError', () => {
    const malos: string[] = []
    for (const ruta of ARCHIVOS) {
      sinComentarios(readFileSync(join(RAIZ, ruta), 'utf8')).forEach((l, i) => {
        if (/HTTP \$\{/.test(l) && !/throw new Error\(/.test(l) && !/new Error\(/.test(l)) malos.push(`${ruta}:${i + 1} ${l.trim()}`)
      })
    }
    expect(malos).toEqual([])
  })

  it('las excepciones siguen existiendo', () => {
    for (const ruta of Object.keys(EXCEPCIONES)) expect(readFileSync(join(RAIZ, ruta), 'utf8')).toMatch(/\.message/)
  })
})

describe('LS421 · textoDelError, lo que muestran los catch', () => {
  it('lo crudo de JavaScript y de la red nunca llega a la pantalla', () => {
    expect(textoDelError(new TypeError('Failed to fetch'))).toBe(ERRORES.sinConexion)
    expect(textoDelError(new Error('NetworkError when attempting to fetch resource.'))).toBe(ERRORES.sinConexion)
    expect(textoDelError(new SyntaxError('Unexpected token < in JSON at position 0'))).toBe(ERRORES.generico)
    expect(textoDelError(new TypeError("Cannot read properties of undefined (reading 'x')"))).toBe(ERRORES.generico)
    expect(textoDelError(new Error('HTTP 500'))).toBe(ERRORES.generico)
    expect(textoDelError(new Error('Internal Server Error'))).toBe(ERRORES.generico)
  })
  it('el texto del servidor, en castellano, se muestra tal cual', () => {
    expect(textoDelError(new Error('Ese código no existe.'))).toBe('Ese código no existe.')
  })
})
