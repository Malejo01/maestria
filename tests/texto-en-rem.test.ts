/**
 * LS393 y LS397 · Los tamaños de letra y los interlineados de la interfaz van en rem (o sin unidad), no en px: con «solo agrandar el texto» (tamaño de letra del navegador o del
 * sistema) un `text-[15px]` no se mueve y un `text-[0.9375rem]` sí. `text-[Npx]` es lo mismo que `text-[N/16rem]` a zoom normal.
 * Quedan en px las clases tipográficas de `app/tokens.css` (`.cuerpo`, `.nota`…): vienen del generador de tokens y se anotaron para Mauro.
 */
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'

const RAIZ = join(__dirname, '..')
const TEXTO_EN_PX = /(?<![\w-])((?:[\w[\]-]+:)*)(?:text|leading)-\[(\d+(?:\.\d+)?)px\]/g

/** Excepciones justificadas: ruta → motivo. Hoy no hay ninguna (el ícono PWA y los mails no usan clases de Tailwind). */
const EXCEPCIONES: Record<string, string> = {}

export function enPx(codigo: string): string[] {
  return codigo.split(/\r?\n/).flatMap((l, i) => [...l.matchAll(TEXTO_EN_PX)].map((m) => `${i + 1}: ${m[0]}`))
}

function archivosDe(ruta: string): string[] {
  const abs = join(RAIZ, ruta)
  if (statSync(abs).isFile()) return [ruta]
  return readdirSync(abs).flatMap((n) => archivosDe(join(ruta, n)))
}

describe('texto en rem', () => {
  it('el detector ve text-[Npx] con variantes y deja pasar rem, clases del sistema y colores', () => {
    expect(enPx('<p className="text-[15px] sm:text-[40px]">')).toEqual(['1: text-[15px]', '1: sm:text-[40px]'])
    expect(enPx('<p className="text-[10.5px]">')).toHaveLength(1)
    expect(enPx('<p className="leading-[14px] md:leading-[21px]">')).toEqual(['1: leading-[14px]', '1: md:leading-[21px]'])
    expect(enPx('<p className="leading-[1.5] leading-[0.875rem] leading-5">')).toEqual([])
    expect(enPx('<p className="text-[0.9375rem] text-sm cuerpo-s text-[var(--x)] size-[42px]">')).toEqual([])
  })

  it('ningún text-[Npx] ni leading-[Npx] en app/ ni components/', () => {
    const fuera: string[] = []
    for (const archivo of [...archivosDe('app'), ...archivosDe('components')]) {
      const ruta = archivo.replaceAll('\\', '/')
      if (!/\.(tsx|ts)$/.test(ruta) || ruta.includes('.test.') || EXCEPCIONES[ruta]) continue
      for (const h of enPx(leerFuente(join(RAIZ, archivo), 'utf8'))) fuera.push(`${ruta}:${h}`)
    }
    expect(fuera, 'Usá text-[N/16rem] (15px = text-[0.9375rem]), leading-[proporción] (21px sobre 14px = leading-[1.5]) o una clase del sistema').toEqual([])
  })

  it('las excepciones siguen siendo necesarias', () => {
    for (const ruta of Object.keys(EXCEPCIONES)) expect(enPx(leerFuente(join(RAIZ, ruta), 'utf8')).length, ruta).toBeGreaterThan(0)
  })
})
