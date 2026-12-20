/**
 * BS3 · Guardia: los campos llevan `border-borde-control` (3:1, WCAG 1.4.11), no `border-borde` ni `border-borde-fuerte`.
 * Mira `<input>`, `<select>`, `<textarea>` (nativos y los de `components/ui`) y las constantes de clase de campo (`CAMPO`, `campo`).
 * No mira `hover:`/`disabled:` ni lo decorativo (tarjetas, menús, paneles, impresos): eso sigue con `borde` y `borde-fuerte`.
 */
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'

const RAIZ = join(__dirname, '..')

/** Excepciones: `archivo:fragmento` y por qué. Hoy ninguna. */
const EXCEPCIONES: Record<string, string> = {}

const BORDE_VIEJO = /(?<![\w:-])border-borde(?:-fuerte)?(?![\w-])/

function archivosDe(ruta: string): string[] {
  const abs = join(RAIZ, ruta)
  if (statSync(abs).isFile()) return [ruta]
  return readdirSync(abs).flatMap((n) => archivosDe(join(ruta, n)))
}

/** Texto de cada etiqueta de apertura de un campo, hasta su `>` (cuenta llaves para no cortar en `=>`). */
export function etiquetasDeCampo(codigo: string): Array<{ linea: number; texto: string }> {
  const salida: Array<{ linea: number; texto: string }> = []
  for (const m of codigo.matchAll(/<(?:input|select|textarea|Input|Textarea)(?=[\s/>])/g)) {
    let i = m.index! + m[0].length
    let prof = 0
    for (; i < codigo.length; i++) {
      const c = codigo[i]
      if (c === '{') prof++
      else if (c === '}') prof--
      else if (c === '>' && prof === 0) break
    }
    salida.push({ linea: codigo.slice(0, m.index).split('\n').length, texto: codigo.slice(m.index!, i) })
  }
  return salida
}

/** Constantes de clase de un campo: `const CAMPO = '…'`, `const campo = '…'` (en una o dos líneas). */
export function constantesDeCampo(codigo: string): Array<{ linea: number; texto: string }> {
  const salida: Array<{ linea: number; texto: string }> = []
  for (const m of codigo.matchAll(/\bconst\s+(?:CAMPO|campo|CLASE_CAMPO|AREA)\w*\s*=\s*(['"`])((?:(?!\1)[\s\S])*)\1/g)) {
    salida.push({ linea: codigo.slice(0, m.index).split('\n').length, texto: m[2] })
  }
  return salida
}

describe('BS3 · el detector', () => {
  it('ve un input con el borde viejo, también con `=>` adentro', () => {
    const c = '<div>\n<input onChange={(e) => f(e)} className="border border-borde-fuerte px-3" />\n</div>'
    expect(etiquetasDeCampo(c).filter((e) => BORDE_VIEJO.test(e.texto))).toHaveLength(1)
  })
  it('deja pasar border-borde-control, hover: y disabled:', () => {
    expect(BORDE_VIEJO.test('border border-borde-control hover:border-borde-fuerte disabled:border-borde')).toBe(false)
    expect(BORDE_VIEJO.test('border border-borde')).toBe(true)
  })
  it('ve una constante CAMPO', () => {
    expect(constantesDeCampo("const CAMPO = 'h-11 border border-borde-fuerte'")).toHaveLength(1)
  })
})

describe('BS3 · ningún campo usa un borde que no llega a 3:1', () => {
  it('app/ y components/ (menos components/ui, ver abajo)', () => {
    const malos: string[] = []
    for (const archivo of [...archivosDe('app'), ...archivosDe('components')]) {
      const ruta = archivo.split('\\').join('/')
      if (!/\.tsx$/.test(ruta) || /\.test\./.test(ruta)) continue
      const codigo = leerFuente(join(RAIZ, archivo), 'utf8')
      for (const e of [...etiquetasDeCampo(codigo), ...constantesDeCampo(codigo)]) {
        if (BORDE_VIEJO.test(e.texto) && !EXCEPCIONES[`${ruta}:${e.linea}`]) malos.push(`${ruta}:${e.linea}`)
      }
    }
    expect(malos, 'Un campo usa border-borde o border-borde-fuerte: usá border-borde-control').toEqual([])
  })

  it('los primitivos de shadcn toman el borde de --input, que es borde-control', () => {
    const globals = leerFuente(join(RAIZ, 'app/globals.css'), 'utf8')
    expect(globals).toMatch(/--input:\s*var\(--borde-control\)/)
  })
})
