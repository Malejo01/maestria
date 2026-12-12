/**
 * LS380 · Ningún .tsx pinta con un color fijo: los SVG usan `currentColor`, `var(--token)` o clases `fill-*`/`stroke-*` de tokens,
 * así que cambian solos con el modo oscuro. Busca `fill=`/`stroke=`/`stopColor=` (y `color`/`background` en `style`) con un
 * hexadecimal, `rgb()/hsl()` o `white`/`black`. Excepción justificada: `app/global-error.tsx` (cuando se muestra, la hoja de estilos no cargó).
 * `lib/grafico.ts` (el SVG del Moodle XML) no es .tsx ni interfaz: se exporta aparte y se ve en negro sobre blanco.
 */
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'

const RAIZ = join(__dirname, '..')
const COLOR = String.raw`(?:#[0-9a-fA-F]{3,8}\b|(?:rgb|rgba|hsl|hsla|oklch)\(|white\b|black\b)`
const ATRIBUTO = new RegExp(String.raw`\b(?:fill|stroke|stopColor|floodColor|lightingColor)=(?:"|'|\{\s*['"\x60])\s*${COLOR}`)
const ESTILO = new RegExp(String.raw`\b(?:color|background|backgroundColor|borderColor|fill|stroke)\s*:\s*['"\x60]\s*${COLOR}`)

const EXCEPCIONES: Record<string, string> = {
  'app/global-error.tsx': 'Se muestra cuando la hoja de estilos de la app no cargó: no hay variables que leer.',
}

export function coloresFijos(codigo: string): number[] {
  return codigo.split(/\r?\n/).flatMap((l, i) => (ATRIBUTO.test(l) || ESTILO.test(l) ? [i + 1] : []))
}

function archivosDe(ruta: string): string[] {
  const abs = join(RAIZ, ruta)
  if (statSync(abs).isFile()) return [ruta]
  return readdirSync(abs).flatMap((n) => archivosDe(join(ruta, n)))
}

describe('colores fijos en SVG y estilos', () => {
  it('el detector ve el color fijo y deja pasar los tokens', () => {
    expect(coloresFijos('<path fill="#ff0000" />')).toEqual([1])
    expect(coloresFijos('<rect fill="white" />')).toEqual([1])
    expect(coloresFijos("<path stroke={'#abc'} />")).toEqual([1])
    expect(coloresFijos("<div style={{ color: '#15181d' }} />")).toEqual([1])
    expect(coloresFijos('<circle stroke="rgb(1,2,3)" />')).toEqual([1])
    expect(coloresFijos('<path fill="currentColor" stroke="var(--superficie-tarjeta)" fill="none" />')).toEqual([])
    expect(coloresFijos('<rect className="fill-superficie-tarjeta" />')).toEqual([])
  })

  it('ningún .tsx de la app tiene un color fijo', () => {
    const fuera: string[] = []
    const usadas = new Set<string>()
    for (const archivo of [...archivosDe('app'), ...archivosDe('components')]) {
      const ruta = archivo.replaceAll('\\', '/')
      if (!/\.tsx$/.test(ruta) || ruta.includes('.test.')) continue
      const lineas = coloresFijos(leerFuente(join(RAIZ, archivo), 'utf8'))
      if (lineas.length && EXCEPCIONES[ruta]) usadas.add(ruta)
      else for (const n of lineas) fuera.push(`${ruta}:${n}`)
    }
    expect(fuera, 'Usá currentColor, var(--token) o una clase de token: un color fijo no cambia con el modo oscuro').toEqual([])
    expect([...usadas].sort(), 'Una excepción ya no se usa: sacala de la lista').toEqual(Object.keys(EXCEPCIONES).sort())
  })
})
