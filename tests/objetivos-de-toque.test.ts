/** LS402 · Guardia de objetivos de toque (WCAG 2.5.8). Ver `tests/lib/objetivos-de-toque.ts` y docs/calidad/ls402-toque.md. */
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'
import { analizarToque } from './lib/objetivos-de-toque'

const RAIZ = join(__dirname, '..')

function archivosDe(ruta: string): string[] {
  const abs = join(RAIZ, ruta)
  if (statSync(abs).isFile()) return [ruta]
  return readdirSync(abs).flatMap((n) => archivosDe(join(ruta, n)))
}

describe('analizador de objetivos de toque', () => {
  it('botón solo-ícono de 24 px o menos', () => {
    expect(analizarToque('<button className="size-6"><X /></button>')).toEqual([{ linea: 1, tag: 'button', motivo: 'boton-solo-icono-chico' }])
    expect(analizarToque('<Button className="h-5 w-5 p-0"><X /></Button>')).toHaveLength(1)
    expect(analizarToque('<Boton className="size-4">x</Boton>')).toHaveLength(1)
  })

  it('botón de 36 px (min-h-9) falla; min-h-11 pasa', () => {
    expect(analizarToque('<button className="min-h-9 px-3">Ver</button>')).toEqual([{ linea: 1, tag: 'button', motivo: 'boton-bajo' }])
    expect(analizarToque('<Boton variante="secundario" className="min-h-9">x</Boton>')).toHaveLength(1)
    expect(analizarToque('<button className="min-h-11 px-3">Ver</button>')).toEqual([])
    expect(analizarToque('<span className="min-h-8">x</span>')).toEqual([])
  })

  it('con área extendida, 44 px o más grande, pasa', () => {
    expect(analizarToque('<button className="relative size-6 after:absolute after:-inset-2"><X /></button>')).toEqual([])
    expect(analizarToque('<button className="size-6 min-h-11 min-w-11"><X /></button>')).toEqual([])
    expect(analizarToque('<button className="size-11"><X /></button>')).toEqual([])
    expect(analizarToque('<button className="h-6 px-3">Ver</button>')).toEqual([])
    expect(analizarToque('<span className="size-4"><X /></span>')).toEqual([])
  })

  it('casillas: el tamaño del navegador y size-4 fallan; size-5, una etiqueta alta o size-5 en Checkbox pasan', () => {
    expect(analizarToque('<input type="radio" name="a" />')).toEqual([{ linea: 1, tag: 'input', motivo: 'casilla-chica' }])
    expect(analizarToque('<input type="checkbox" className="size-4" />')).toHaveLength(1)
    expect(analizarToque('<Checkbox id="a" />')).toHaveLength(1)
    expect(analizarToque('<input type="checkbox" className="size-5 accent-accion" />')).toEqual([])
    expect(analizarToque('<Checkbox className="size-5" />')).toEqual([])
    expect(analizarToque('<label className="flex min-h-11 gap-2"><input type="checkbox" /> x</label>')).toEqual([])
    expect(analizarToque('<label className="flex gap-2"><input type="checkbox" /> x</label>')).toHaveLength(1)
    expect(analizarToque('<input type="text" />')).toEqual([])
  })
})

describe('el código de la app', () => {
  it('ningún botón solo-ícono chico, botón bajo ni casilla chica', () => {
    const fuera: string[] = []
    for (const archivo of [...archivosDe('app'), ...archivosDe('components')]) {
      const ruta = archivo.replaceAll('\\', '/')
      if (!/\.tsx$/.test(ruta) || ruta.includes('.test.') || ruta.startsWith('components/ui/')) continue
      for (const h of analizarToque(leerFuente(join(RAIZ, archivo), 'utf8'))) fuera.push(`${ruta}:${h.linea} ${h.motivo} <${h.tag}>`)
    }
    expect(fuera, 'Objetivo de toque: 44 px (size-11), o al menos 24 px con área extendida (after:-inset-2); casillas size-5 o dentro de una label min-h-11').toEqual([])
  })
})
